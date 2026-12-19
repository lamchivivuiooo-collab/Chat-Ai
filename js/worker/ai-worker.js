// ============================================================
// WEB WORKER - chạy toàn bộ bộ não AI ở nền, giao diện không khựng.
// Giao thức: {id, method, params} -> {id, ok, result} | {id, ok:false, error}
// Tiến trình dài (evaluation) gửi thêm {id, progress}.
// Hủy xử lý: message {type:'cancel', requestId}
// ============================================================

import { createEngineAPI } from '../engine/api.js';

let api = null;
const canceledRequests = new Set();

self.onmessage = async (event) => {
  const data = event.data;

  // lệnh hủy riêng
  if (data && data.type === 'cancel') {
    canceledRequests.add(data.requestId);
    return;
  }

  const { id, method, params } = data || {};
  if (!id || !method) return;

  try {
    if (!api) api = await createEngineAPI();
    if (method === 'init') {
      api.onProgress = null; // reset
    }
    const fn = api[method];
    if (typeof fn !== 'function') {
      self.postMessage({ id, ok: false, error: `Không có phương thức "${method}".` });
      return;
    }
    // tiến trình cho evaluation
    const wrappedParams = { ...(params || {}) };
    if (method === 'runEvaluation') {
      wrappedParams.onProgress = (p) => {
        if (canceledRequests.has(id)) return;
        self.postMessage({ id, progress: p });
      };
    }
    if (canceledRequests.has(id)) {
      canceledRequests.delete(id);
      self.postMessage({ id, ok: false, error: 'Đã hủy.' });
      return;
    }
    const result = await fn(wrappedParams);
    canceledRequests.delete(id);
    self.postMessage({ id, ok: true, result });
  } catch (e) {
    canceledRequests.delete(id);
    self.postMessage({ id, ok: false, error: (e && e.message) || String(e) });
  }
};
