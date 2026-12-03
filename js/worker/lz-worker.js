// Compressão do save fora da thread da tela.
importScripts("../core/lz.js" + self.location.search);
onmessage = ev => { const { id, text } = ev.data; postMessage({ id, z: CSLZ.pack(text) }); };
