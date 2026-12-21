(() => {
  async function apiReq(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || (data && data.ok === false)) {
      throw new Error((data && data.error) || `HTTP ${res.status}`);
    }
    return data || {};
  }

  window.ThacoCloud = {
    async getCurrentAuthUser() {
      try {
        const res = await apiReq('/api/auth', { method: 'GET' });
        return res.user || null;
      } catch {
        return null;
      }
    },

    async loadAllState() {
      const res = await apiReq('/api/valuation?action=loadAllState', { method: 'GET' });
      return res.state || {};
    },

    async saveStateKey(id, payload) {
      await apiReq('/api/valuation', {
        method: 'POST',
        body: JSON.stringify({ action: 'saveStateKey', id, payload })
      });
    },

    async listImageKeys() {
      const res = await apiReq('/api/valuation?action=listImageKeys', { method: 'GET' });
      return res.keys || [];
    },

    async loadImagesForModel(modelId) {
      const res = await apiReq(`/api/valuation?action=loadImagesForModel&modelId=${encodeURIComponent(modelId)}`, { method: 'GET' });
      return res.images || {};
    },

    async saveCarImage(key, src) {
      await apiReq('/api/valuation', {
        method: 'POST',
        body: JSON.stringify({ action: 'saveCarImage', key, src })
      });
    },

    async deleteCarImage(key) {
      await apiReq('/api/valuation', {
        method: 'POST',
        body: JSON.stringify({ action: 'deleteCarImage', key })
      });
    },

    async loadHistory() {
      const res = await apiReq('/api/valuation?action=loadHistory', { method: 'GET' });
      return res.history || [];
    },

    async loadInternalRefs() {
      const res = await apiReq('/api/valuation?action=loadInternalRefs', { method: 'GET' });
      return res.refs || [];
    },

    async addHistoryItem(item) {
      await apiReq('/api/valuation', {
        method: 'POST',
        body: JSON.stringify({ action: 'addHistoryItem', item })
      });
    },

    async deleteHistoryItem(id) {
      await apiReq('/api/valuation', {
        method: 'POST',
        body: JSON.stringify({ action: 'deleteHistoryItem', id })
      });
    },

    async clearHistory() {
      await apiReq('/api/valuation', {
        method: 'POST',
        body: JSON.stringify({ action: 'clearHistory' })
      });
    },

    async importFromSupabase() {
      return apiReq('/api/valuation', {
        method: 'POST',
        body: JSON.stringify({ action: 'importFromSupabase' })
      });
    }
  };
})();
