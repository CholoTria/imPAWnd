const fs = require('fs');

global.window = {
  addEventListener: () => {},
  document: { readyState: 'complete', addEventListener: () => {} }
};
global.document = global.window.document;

require('../client/src/js/smart-refresh.js');

console.log('SmartRefresh loaded:', typeof window.SmartRefresh);

let called = false;
window.SmartRefresh.subscribe('animals', (p) => {
  called = true;
  console.log('Subscriber callback executed with payload:', p);
});

window.SmartRefresh.notify('animals', { test: true });

setTimeout(() => {
  console.log('Subscriber called:', called);
  const changed1 = window.SmartRefresh.hasDataChanged('test', [{ id: 1 }]);
  console.log('First data changed:', changed1);
  const changed2 = window.SmartRefresh.hasDataChanged('test', [{ id: 1 }]);
  console.log('Same data changed:', changed2);
  const changed3 = window.SmartRefresh.hasDataChanged('test', [{ id: 1 }, { id: 2 }]);
  console.log('New item data changed:', changed3);
}, 400);
