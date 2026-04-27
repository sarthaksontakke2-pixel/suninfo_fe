import React, { useRef, useState, useCallback, useEffect } from 'react';

export default function CameraModal({ onCapture, onClose }) {
  const videoRef  = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [phase,   setPhase]   = useState('idle');  // idle | live | preview
  const [zoom,    setZoom]    = useState(1);
  const [preview, setPreview] = useState(null);
  const [error,   setError]   = useState('');

  // ── Stop camera stream ───────────────────────────────────────────────────
  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  }, []);

  // ── Wire the stream to the <video> element once phase === 'live' ─────────
  // The key fix: video element only exists in DOM when phase === 'live',
  // so we must assign srcObject in a useEffect that runs AFTER React renders.
  useEffect(() => {
    if (phase === 'live' && streamRef.current && videoRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [phase]);

  // ── Cleanup on unmount ───────────────────────────────────────────────────
  useEffect(() => () => stopStream(), [stopStream]);

  // ── Request camera permission and start stream ───────────────────────────
  const startCamera = useCallback(async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      streamRef.current = stream;
      setPhase('live'); // triggers useEffect above which wires the video
    } catch (e) {
      setError('Camera error: ' + (e.message || 'Permission denied'));
    }
  }, []);

  // ── Capture frame from video ─────────────────────────────────────────────
  const handleCapture = useCallback(() => {
    const v = videoRef.current;
    const c = canvasRef.current;
    if (!v || !c || !v.videoWidth) return;

    const SIZE = 480;
    c.width = SIZE;
    c.height = SIZE;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, SIZE, SIZE);

    // Draw circular crop with zoom
    ctx.save();
    ctx.beginPath();
    ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2, 0, Math.PI * 2);
    ctx.clip();

    const vw = v.videoWidth, vh = v.videoHeight;
    const srcW = vw / zoom, srcH = vh / zoom;
    const srcX = (vw - srcW) / 2,  srcY = (vh - srcH) / 2;
    ctx.drawImage(v, srcX, srcY, srcW, srcH, 0, 0, SIZE, SIZE);
    ctx.restore();

    const dataUrl = c.toDataURL('image/jpeg', 0.92);
    stopStream();
    setPreview(dataUrl);
    setPhase('preview');
  }, [zoom, stopStream]);

  // ── Confirm captured photo ───────────────────────────────────────────────
  const handleConfirm = useCallback(async () => {
    if (!preview) return;
    const blob = await fetch(preview).then(r => r.blob());
    onCapture(new File([blob], `cam_${Date.now()}.jpg`, { type: 'image/jpeg' }));
  }, [preview, onCapture]);

  // ── Retake ───────────────────────────────────────────────────────────────
  const handleRetake = useCallback(() => {
    setPreview(null);
    setZoom(1);
    setPhase('idle');
  }, []);

  // ── Close ────────────────────────────────────────────────────────────────
  const handleClose = useCallback(() => {
    stopStream();
    onClose();
  }, [stopStream, onClose]);

  return (
    <div className="modal-overlay" onClick={handleClose}>
      <div className="camera-modal" onClick={e => e.stopPropagation()}>

        <div className="modal-header">
          <h2>📷 Take Photo</h2>
          <button className="modal-close" onClick={handleClose}>✕</button>
        </div>

        <div style={{ padding: '20px', textAlign: 'center' }}>

          {error && (
            <div style={{
              background: 'var(--error-bg)', border: '1px solid var(--error)',
              borderRadius: 'var(--radius-sm)', padding: '10px 14px',
              color: 'var(--error)', fontSize: '.82rem', marginBottom: 14,
            }}>
              ⚠️ {error}
            </div>
          )}

          {/* ── IDLE ─────────────────────────────────────────────────────── */}
          {phase === 'idle' && (
            <>
              <div className="camera-placeholder">
                <span style={{ fontSize: '2.8rem' }}>📷</span>
                <span style={{ fontSize: '.85rem', marginTop: 6 }}>Camera will open here</span>
              </div>
              <button className="btn btn-primary" style={{ marginTop: 18 }} onClick={startCamera}>
                🎥 Start Camera
              </button>
            </>
          )}

          {/* ── LIVE — video renders inside circular mask ─────────────────── */}
          {phase === 'live' && (
            <>
              <div className="camera-circle-outer">
                {/*
                  CRITICAL: video must NOT have transform:scale here —
                  overflow:hidden on the parent already clips it.
                  We apply zoom as a CSS transform on a wrapper inside the circle.
                */}
                <div style={{
                  width: '100%', height: '100%',
                  transform: `scale(${zoom})`,
                  transformOrigin: 'center center',
                }}>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </div>
              </div>

              {/* Zoom slider */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '14px 8px 0', padding: '0 4px' }}>
                <span style={{ fontSize: '.85rem' }}>🔍</span>
                <input
                  type="range" min="1" max="3" step="0.05"
                  value={zoom}
                  onChange={e => setZoom(parseFloat(e.target.value))}
                  style={{ flex: 1, accentColor: 'var(--primary)', cursor: 'pointer', height: 4 }}
                />
                <span style={{ fontFamily: 'monospace', fontSize: '.8rem', color: 'var(--primary)', fontWeight: 700, minWidth: 36 }}>
                  {zoom.toFixed(1)}×
                </span>
              </div>

              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 16 }}>
                <button className="btn btn-primary" onClick={handleCapture}>📸 Capture</button>
                <button className="btn btn-outline" onClick={handleClose}>Cancel</button>
              </div>
            </>
          )}

          {/* ── PREVIEW ──────────────────────────────────────────────────── */}
          {phase === 'preview' && preview && (
            <>
              <img
                src={preview} alt="preview"
                style={{
                  width: 280, height: 280, borderRadius: '50%', objectFit: 'cover',
                  border: '3px solid var(--success)',
                  boxShadow: '0 0 0 6px rgba(34,197,94,.15)',
                  margin: '0 auto', display: 'block',
                }}
              />
              <p style={{ color: 'var(--text-muted)', fontSize: '.82rem', margin: '12px 0 16px' }}>
                Looks good? Confirm to use this photo.
              </p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
                <button className="btn btn-success" onClick={handleConfirm}>✅ Use This Photo</button>
                <button className="btn btn-outline" onClick={handleRetake}>🔄 Retake</button>
              </div>
            </>
          )}
        </div>

        <canvas ref={canvasRef} style={{ display: 'none' }} />
      </div>
    </div>
  );
}
