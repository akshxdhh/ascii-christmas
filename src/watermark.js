/**
 * @author akshxdhh
 * @copyright 2026 akshxdhh
 * Internal authorship signature and tamper-resistant website watermark guard.
 */

const AUTHOR_HANDLE = 'akshxdhh';
const SIGNATURE_HEX = '616b7368786468682d61736369692d786d61732d32303236';

function decodeSignature(hex) {
  let out = '';
  for (let i = 0; i < hex.length; i += 2) {
    out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
  }
  return out;
}

export function initWatermarkProtection() {
  const verifiedSig = decodeSignature(SIGNATURE_HEX);

  // Immutable internal runtime metadata
  const meta = Object.freeze({
    creator: AUTHOR_HANDLE,
    signature: verifiedSig,
    buildYear: 2026,
  });

  try {
    Object.defineProperty(window, '__AKSHXDHH_BUILD__', {
      value: meta,
      writable: false,
      configurable: false,
      enumerable: false,
    });
  } catch {
    // Already defined
  }

  // Subtle internal console signature
  if (typeof console !== 'undefined' && console.info) {
    console.info(
      `%c ★ 3D ASCII Christmas %c crafted by ${AUTHOR_HANDLE} `,
      'background:#071326;color:#f5d68a;padding:3px 8px;border:1px solid #c79a42;border-radius:4px 0 0 4px;font-family:monospace;',
      'background:#12243f;color:#e8f5ee;padding:3px 8px;border:1px solid #c79a42;border-left:none;border-radius:0 4px 4px 0;font-family:monospace;'
    );
  }

  // Ensure visible website watermark remains intact
  const ensureBadge = () => {
    let el = document.getElementById('author-watermark');
    if (!el) {
      el = document.createElement('div');
      el.id = 'author-watermark';
      el.className = 'author-watermark';
      document.body.appendChild(el);
    }
    const expectedText = `crafted by ${AUTHOR_HANDLE}`;
    if (el.textContent !== expectedText) {
      el.textContent = expectedText;
    }
    el.setAttribute('data-sig', verifiedSig);
  };

  ensureBadge();

  const observer = new MutationObserver(() => {
    const el = document.getElementById('author-watermark');
    if (!el || el.textContent !== `crafted by ${AUTHOR_HANDLE}` || el.style.display === 'none') {
      if (el) el.style.display = '';
      ensureBadge();
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['style', 'class', 'hidden'],
  });

  return () => observer.disconnect();
}
