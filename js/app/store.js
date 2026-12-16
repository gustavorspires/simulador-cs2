// Armazenamento do navegador num lugar só. O navegador pode recusar (modo privado, cota cheia, armazenamento
// bloqueado): aqui isso vira valor padrão na leitura e false na escrita, sem try/catch espalhado pelas telas.
const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  getRaw(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  setRaw(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
  remove(k) { try { localStorage.removeItem(k); return true; } catch (e) { return false; } },
  // Chaves e textos guardados que passam no filtro (backup).
  dump(filter) { const out = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (filter(k)) out[k] = localStorage.getItem(k); } } catch (e) { } return out; },
  // Troca tudo que passa no filtro pelas entradas novas; se não couber, volta o que havia e lança o erro.
  replace(filter, entries) {
    const old = store.dump(filter);
    for (const k of Object.keys(old)) store.remove(k);
    try { for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }
    catch (e) { for (const k of Object.keys(entries)) store.remove(k); for (const [k, v] of Object.entries(old)) store.setRaw(k, v); throw e; }
  }
};
