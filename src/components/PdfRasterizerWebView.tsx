import React, {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useRef,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';

export interface PdfRasterizerHandle {
  rasterizePdfToJpeg: (pdfBase64: string) => Promise<string>;
}

const PDF_RASTER_HTML = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>PDF Rasterizer</title>
</head>
<body>
<script>
(function() {
  var libsReady = false;
  var loadErrorMsg = '';

  function postMsg(obj) {
    try {
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(obj));
    } catch (e) {}
  }

  function loadScript(src) {
    return new Promise(function(resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function() { reject(new Error('Impossibile caricare libreria PDF: ' + src)); };
      document.head.appendChild(s);
    });
  }

  (async function initPdf() {
    try {
      await loadScript('https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js');
      if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
      }
      libsReady = true;
      postMsg({ type: 'ready' });
    } catch (err) {
      loadErrorMsg = err && err.message ? err.message : String(err);
      postMsg({ type: 'engine_error', error: loadErrorMsg });
    }
  })();

  function base64ToUint8Array(b64) {
    var bin = atob(b64);
    var len = bin.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }

  window.__rasterizePdfToJpeg = async function(jobId, pdfBase64) {
    var merged = null;
    try {
      if (!libsReady) {
        throw new Error(loadErrorMsg || 'Libreria PDF non ancora pronta.');
      }
      var bytes = base64ToUint8Array(pdfBase64);
      var pdf = await window.pdfjsLib.getDocument({ data: bytes }).promise;
      var pageCount = Math.min(pdf.numPages, 2);
      var canvases = [];
      var totalH = 0;
      var targetWidth = 1800;

      for (var p = 1; p <= pageCount; p++) {
        var page = await pdf.getPage(p);
        var baseVp = page.getViewport({ scale: 1 });
        var scale = targetWidth / Math.max(1, baseVp.width);
        var vp = page.getViewport({ scale: scale });
        var c = document.createElement('canvas');
        c.width = Math.round(vp.width);
        c.height = Math.round(vp.height);
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        canvases.push(c);
        totalH += c.height;
      }

      if (canvases.length === 1) {
        merged = canvases[0];
      } else {
        merged = document.createElement('canvas');
        merged.width = canvases[0].width;
        merged.height = totalH;
        var mctx = merged.getContext('2d');
        mctx.fillStyle = '#FFFFFF';
        mctx.fillRect(0, 0, merged.width, merged.height);
        var yOff = 0;
        for (var i = 0; i < canvases.length; i++) {
          mctx.drawImage(canvases[i], 0, yOff);
          yOff += canvases[i].height;
          canvases[i].width = 1;
          canvases[i].height = 1;
        }
      }

      var dataUrl = merged.toDataURL('image/jpeg', 0.85);
      var base64Out = dataUrl.split(',')[1] || '';
      postMsg({ type: 'job_done', jobId: jobId, base64: base64Out });
    } catch (err) {
      postMsg({
        type: 'job_error',
        jobId: jobId,
        error: err && err.message ? err.message : String(err)
      });
    } finally {
      if (merged) {
        merged.width = 1;
        merged.height = 1;
      }
    }
  };
})();
</script>
</body>
</html>`;

export const PdfRasterizerWebView = forwardRef<PdfRasterizerHandle>((_, ref) => {
  const webViewRef = useRef<WebView<{}>>(null);
  const readyRef = useRef<boolean>(false);
  const readyWaitersRef = useRef<
    Array<{ resolve: () => void; reject: (err: Error) => void }>
  >([]);
  const activeJobRef = useRef<{
    jobId: string;
    resolve: (b64: string) => void;
    reject: (err: Error) => void;
  } | null>(null);

  const waitUntilReady = useCallback(() => {
    if (readyRef.current) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(
          new Error('Timeout caricamento convertitore PDF: controlla la connessione.')
        );
      }, 20000);
      readyWaitersRef.current.push({
        resolve: () => {
          clearTimeout(timer);
          resolve();
        },
        reject: (err: Error) => {
          clearTimeout(timer);
          reject(err);
        },
      });
    });
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      rasterizePdfToJpeg: async (pdfBase64: string) => {
        await waitUntilReady();
        return new Promise<string>((resolve, reject) => {
          if (!webViewRef.current) {
            reject(new Error('WebView convertitore PDF non disponibile.'));
            return;
          }
          const jobId = `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          const timeoutId = setTimeout(() => {
            if (activeJobRef.current?.jobId === jobId) {
              activeJobRef.current = null;
              reject(new Error('Timeout conversione PDF in immagine.'));
            }
          }, 45000);

          activeJobRef.current = {
            jobId,
            resolve: (b64) => {
              clearTimeout(timeoutId);
              resolve(b64);
            },
            reject: (err) => {
              clearTimeout(timeoutId);
              reject(err);
            },
          };

          const payload = JSON.stringify({ jobId, pdfBase64 });
          const script = `(function(){var p=${payload};window.__rasterizePdfToJpeg && window.__rasterizePdfToJpeg(p.jobId,p.pdfBase64);})();true;`;
          webViewRef.current.injectJavaScript(script);
        });
      },
    }),
    [waitUntilReady]
  );

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'ready') {
        readyRef.current = true;
        const waiters = [...readyWaitersRef.current];
        readyWaitersRef.current = [];
        waiters.forEach((w) => w.resolve());
      } else if (msg.type === 'engine_error') {
        const waiters = [...readyWaitersRef.current];
        readyWaitersRef.current = [];
        waiters.forEach((w) =>
          w.reject(new Error(msg.error || 'Errore convertitore PDF.'))
        );
      } else if (msg.type === 'job_done') {
        const job = activeJobRef.current;
        if (job && job.jobId === msg.jobId) {
          activeJobRef.current = null;
          job.resolve(String(msg.base64 ?? ''));
        }
      } else if (msg.type === 'job_error') {
        const job = activeJobRef.current;
        if (job && job.jobId === msg.jobId) {
          activeJobRef.current = null;
          job.reject(new Error(msg.error || 'Errore conversione PDF.'));
        }
      }
    } catch {
      // ignore non-JSON messages
    }
  };

  return (
    <View style={styles.hiddenWrap} pointerEvents="none">
      <WebView<{}>
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: PDF_RASTER_HTML, baseUrl: 'https://cdn.jsdelivr.net/' }}
        javaScriptEnabled
        domStorageEnabled
        onMessage={handleMessage}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  hiddenWrap: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
    left: -10,
    top: -10,
    overflow: 'hidden',
  },
});
