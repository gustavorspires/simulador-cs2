// Compressão do save fora da thread da tela.
importScripts("../core/lz.js");
onmessage = ev => { const { id, text } = ev.data; postMessage({ id, z: CSLZ.pack(text) }); };
