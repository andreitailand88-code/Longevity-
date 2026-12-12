const shapes = {
 heart:'<path d="M20.8 8.6c0 4.6-8.8 9.7-8.8 9.7S3.2 13.2 3.2 8.6a4.7 4.7 0 0 1 8.8-2.1 4.7 4.7 0 0 1 8.8 2.1Z"/><path d="M6.5 11h2.8l1.4-2.4 2.2 4.2 1.4-1.8h3.2"/>',
 home:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.2"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.2"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.2"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.2"/>',
 diary:'<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4M3 8h3m-3 4h3m-3 4h3"/>',
 workout:'<path d="M8 12h8M3 9v6m3-9v12m12-12v12m3-9v6M3 12h3m12 0h3"/>',
 chart:'<path d="M4 4v16h16M7 15l4-4 3 2 5-6"/>',
 target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>',
 data:'<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 4 14 4 14 0V6M5 12c0 4 14 4 14 0"/>',
 shield:'<path d="M12 3l7 3v5c0 4-2.5 7-7 10-4.5-3-7-6-7-10V6l7-3Z"/><path d="m9 12 2 2 4-4"/>',
 calendar:'<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 4v4m8-4v4M4 11h16"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 scale:'<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 10a5 5 0 0 1 8 0m-4 2 2-3"/>',
 waist:'<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 7v4m4-4v3m4-3v4m4-4v3"/>',
 moon:'<path d="M20.5 14a8.7 8.7 0 0 1-10.7-10.5A8.7 8.7 0 1 0 20.5 14Z"/>',
 pulse:'<path d="M2 12h5l3-7 4 14 3-7h5"/>',
 arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
 down:'<path d="M12 4v15m-5-5 5 5 5-5"/>',
 sparkle:'<path d="M12 2c0 6 4 10 10 10-6 0-10 4-10 10 0-6-4-10-10-10 6 0 10-4 10-10Z"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
 smile:'<circle cx="12" cy="12" r="8"/><path d="M8.5 14c1.5 2 5.5 2 7 0M9 10h.1m5.8 0h.1"/>',
 knee:'<path d="M8 3v5l4 4 4-2V3M8 21v-5l4-4m4 9v-6l-4-3"/><circle cx="12" cy="12" r="2.5"/>',
};
export function icon(name) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(shapes[name] ?? '')+'</svg>';
}
