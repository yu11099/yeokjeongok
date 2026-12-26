// 네 줄에 붙은 키. 글자판 언어와 상관없이 자판의 위치(code)로 기억한다. (test/keys.test.mjs)
export const DEFAULT = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
const RESERVED = /^(Escape|Enter|NumpadEnter|Tab|CapsLock|Lang\d|Convert|NonConvert|F\d+|(Shift|Control|Alt|Meta|OS)(Left|Right)?|ContextMenu|)$/;
const SIGN = { ArrowLeft: '←', ArrowDown: '↓', ArrowUp: '↑', ArrowRight: '→', Space: '␣', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`', Backspace: '⌫' };

export const usable = code => !RESERVED.test(code ?? '');
export const name = code => SIGN[code] ?? code.replace(/^(Key|Digit|Numpad)/, '').slice(0, 3);

/** lane의 키를 code로 바꾼다. 다른 줄이 쓰던 키면 서로 맞바꾼다. */
export function assign(keys, lane, code) {
  if (!usable(code)) return keys;
  const next = [...keys], other = keys.indexOf(code);
  if (other >= 0) next[other] = keys[lane];
  next[lane] = code;
  return next;
}
/** 저장된 값이 이상하면 기본 키로 돌아간다. */
export function parse(text) {
  try {
    const k = JSON.parse(text);
    if (Array.isArray(k) && k.length === 4 && new Set(k).size === 4 && k.every(c => typeof c === 'string' && usable(c))) return k;
  } catch { /* 저장된 값이 없거나 깨짐 */ }
  return [...DEFAULT];
}
