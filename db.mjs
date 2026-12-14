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
export async function load(db) {
  const transaction = db.transaction(['entries','workouts','settings']);
  const [entries,workouts,goals] = await Promise.all([
    read(transaction.objectStore('entries').getAll()),
    read(transaction.objectStore('workouts').getAll()),
    read(transaction.objectStore('settings').get('goals')),
  ]);
  return {entries,workouts,goals:goals ?? {...defaults}};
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
export function restore(db,backup) {
  const data = validateBackup(backup);
  return write(db,['entries','workouts','settings'],t=>{
    for (const name of ['entries','workouts']) {
      const store = t.objectStore(name);
      store.clear();
      for (const record of data[name]) store.add(record);
    }
    t.objectStore('settings').put(data.goals,'goals');
  });
}

export async function importWeights(db, entries) {
  let added=0;
  await write(db,['entries'],transaction=>{
    const store=transaction.objectStore('entries');
    for (const entry of entries) {
      const request=store.get(entry.date);
      request.onsuccess=()=>{
        const current=request.result;
        if (current?.weight!=null) return;
        store.put({...current,...entry});
        added++;
      };
    }
  });
  return added;
}
