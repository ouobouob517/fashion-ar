// 相機 + QR 掃描。優先用瀏覽器內建 BarcodeDetector，不支援時（例如 iPhone Safari）改用 jsQR。
const Scanner = (() => {
  let stream = null, timer = null, detector = null, canvas = null, jsqrLoading = null;
  let last = { text: '', t: 0 };

  function loadJsQR() {
    if (window.jsQR) return Promise.resolve();
    if (!jsqrLoading) {
      jsqrLoading = new Promise((ok, fail) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
        s.onload = ok; s.onerror = () => fail(new Error('無法載入 QR 解碼程式，請確認網路連線'));
        document.head.appendChild(s);
      });
    }
    return jsqrLoading;
  }

  async function startCamera(video) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
      throw new Error('這個瀏覽器不能開相機。請用 https 網址開啟，或改用手動選卡。');
    stopCamera();
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false,
    });
    video.srcObject = stream;
    video.setAttribute('playsinline', '');
    await video.play();
    return stream;
  }

  // onCode(text) 每次讀到 QR 時呼叫；同一張卡 1.8 秒內不重複觸發
  async function start(video, onCode) {
    await startCamera(video);
    if ('BarcodeDetector' in window) {
      try {
        const fmts = await BarcodeDetector.getSupportedFormats();
        if (fmts.includes('qr_code')) detector = new BarcodeDetector({ formats: ['qr_code'] });
      } catch (e) { detector = null; }
    }
    if (!detector) await loadJsQR();
    canvas = canvas || document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const tick = async () => {
      if (!stream) return;
      if (video.readyState >= 2) {
        let text = null;
        try {
          if (detector) {
            const r = await detector.detect(video);
            if (r.length) text = r[0].rawValue;
          } else {
            const w = 480, h = Math.round(480 * video.videoHeight / video.videoWidth) || 360;
            canvas.width = w; canvas.height = h;
            ctx.drawImage(video, 0, 0, w, h);
            const img = ctx.getImageData(0, 0, w, h);
            const r = window.jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
            if (r) text = r.data;
          }
        } catch (e) { /* 單張畫面失敗就略過 */ }
        const now = Date.now();
        if (text && (text !== last.text || now - last.t > 1800)) {
          last = { text, t: now };
          if (navigator.vibrate) navigator.vibrate(60);
          onCode(text);
        }
      }
      timer = setTimeout(tick, 180);
    };
    tick();
  }

  function stopCamera() {
    clearTimeout(timer); timer = null;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }

  return { start, stop: stopCamera, startCamera, isOn: () => !!stream };
})();
