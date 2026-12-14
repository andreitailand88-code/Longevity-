import {emptyHistory,validateHistory} from './eufy.mjs';
import {defaults,validateBackup} from './model.mjs';

export function openDatabase() {
  return new Promise((resolve,reject) => {
    const request = indexedDB.open('longevity-63',1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('entries',{keyPath:'date'});
      request.result.createObjectStore('workouts',{keyPath:'id'});
      request.result.createObjectStore('settings');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Закройте другие окна приложения и повторите попытку.'));
  });
}
function read(request) {
  return new Promise((resolve,reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function write(db,names,action) {
  return new Promise((resolve,reject) => {
    const transaction = db.transaction(names,'readwrite');
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error ?? new Error('Запись прервана.'));
    try { action(transaction); }
    catch (error) { transaction.abort(); reject(error); }
  });
}
const stores = ['entries','workouts','settings'];
const historyKey = 'eufylife-history';
const backupKey = 'eufylife-before-import';
async function snapshot(transaction) {
  const settings=transaction.objectStore('settings');
  const [entries,workouts,goals,eufy]=await Promise.all([
    read(transaction.objectStore('entries').getAll()),
    read(transaction.objectStore('workouts').getAll()),
    read(settings.get('goals')),
    read(settings.get(historyKey)),
  ]);
  return {entries,workouts,goals:goals??{...defaults},eufy:eufy??emptyHistory()};
}
export const load = db => snapshot(db.transaction(stores));

function atomic(db, names, action) {
  const transaction=db.transaction(names,'readwrite');
  const complete=new Promise((resolve,reject)=>{
    transaction.oncomplete=resolve;
    transaction.onabort=()=>reject(transaction.error??new Error('Запись прервана.'));
  });
  return Promise.all([Promise.resolve().then(()=>action(transaction)).catch(error=>{
    try { transaction.abort(); } catch {}
    throw error;
  }),complete]).then(([result])=>result);
}

export function commitImport(db,revision,selected,date) {
  return atomic(db,stores,async transaction=>{
    const before=await snapshot(transaction);
    if (before.eufy.revision!==revision) throw new Error('История изменилась. Откройте предварительный просмотр заново.');
    if (!selected.length) throw new Error('Выберите хотя бы одну запись для импорта.');
    const settings=transaction.objectStore('settings');
    const records=new Map(before.eufy.records.map(record=>[record.id,record]));
    const changes=selected.map(record=>{
      const previous=records.get(record.id)??null;
      records.set(record.id,record);
      return {id:record.id,previous};
    });
    const id=crypto.randomUUID();
    settings.put({format:'longevity-63',version:1,exportedOn:date,...before},backupKey);
    settings.put({revision:id,records:[...records.values()],last:{id,before:changes}},historyKey);
    return id;
  });
}
export const preImportBackup = db => read(db.transaction('settings').objectStore('settings').get(backupKey));

export function undoImport(db,expectedId) {
  return atomic(db,['settings'],async transaction=>{
    const settings=transaction.objectStore('settings');
    const history=await read(settings.get(historyKey));
    if (!history?.last || history.last.id!==expectedId) throw new Error('Последняя партия изменилась. Обновите страницу.');
    const records=new Map(history.records.map(record=>[record.id,record]));
    for (const {id,previous} of history.last.before) {
      if (previous) records.set(id,previous);
      else records.delete(id);
    }
    settings.put({revision:crypto.randomUUID(),records:[...records.values()],last:null},historyKey);
  });
}
export async function validateFullBackup(backup) {
  return {...validateBackup(backup),eufy:await validateHistory(backup.eufy)};
}
export function saveEntry(db,entry,oldDate) {
  return write(db,['entries'],transaction => {
    const store = transaction.objectStore('entries');
    if (oldDate === entry.date) store.put(entry);
    else {
      if (oldDate) store.delete(oldDate);
      store.add(entry);
    }
  });
}
export const saveWorkout = (db,workout) => write(db,['workouts'],t=>t.objectStore('workouts').put(workout));
export const saveGoals = (db,goals) => write(db,['settings'],t=>t.objectStore('settings').put(goals,'goals'));
export const remove = (db,store,key) => write(db,[store],t=>t.objectStore(store).delete(key));
export async function restore(db,backup) {
  const data = await validateFullBackup(backup);
  return write(db,['entries','workouts','settings'],t=>{
    for (const name of ['entries','workouts']) {
      const store = t.objectStore(name);
      store.clear();
      for (const record of data[name]) store.add(record);
    }
    const settings=t.objectStore('settings');
    settings.put(data.goals,'goals');
    settings.put({...data.eufy,revision:crypto.randomUUID()},historyKey);
    settings.delete(backupKey);
  });
}
