import { haptic } from '../lib/haptics'

interface KeypadProps {
  onKey: (key: string) => void
  dotEnabled?: boolean
}

export function Keypad({ onKey, dotEnabled = true }: KeypadProps) {
  const press = (key: string) => {
    haptic(6)
    onKey(key)
  }
  // keep focus on the amount input (system keyboard stays open for NL typing)
  const hold = (e: React.PointerEvent) => e.preventDefault()
  return (
    <div className="keypad" role="group" aria-label="keypad">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
        <button key={k} onPointerDown={hold} onClick={() => press(k)} aria-label={k}>
          {k}
        </button>
      ))}
      <button className="fn" onPointerDown={hold} onClick={() => dotEnabled && press('.')} disabled={!dotEnabled} aria-label="dot">
        {dotEnabled ? '.' : ''}
      </button>
      <button onPointerDown={hold} onClick={() => press('0')} aria-label="0">
        0
      </button>
      <button className="fn" onPointerDown={hold} onClick={() => press('back')} aria-label="backspace">
        ⌫
      </button>
    </div>
  )
}
