import { useEffect, useState } from 'react'
import { isSoundEnabled, onSoundSettingChange, setSoundEnabled } from '../logic/sound'
import Icon from './Icon'

/** Tap sounds on/off — always in the header, remembered on this device. */
export default function SoundToggle() {
  const [on, setOn] = useState(isSoundEnabled)
  useEffect(() => onSoundSettingChange(setOn), [])
  return (
    <button
      type="button"
      onClick={() => setSoundEnabled(!on)}
      aria-pressed={on}
      aria-label={on ? 'Sound on — turn off' : 'Sound off — turn on'}
      title={on ? 'Turn sounds off' : 'Turn sounds on'}
      data-sound="none"
      className="focus-ring shrink-0 inline-flex items-center gap-1.5 min-h-10 min-w-10 justify-center rounded-full border-2 border-court-900/15 dark:border-white/20 p-2 lg:px-3 text-ink-700/80 dark:text-shuttle-100/80 hover:text-ink-900 dark:hover:text-shuttle-50 cursor-pointer"
    >
      <Icon name={on ? 'sound' : 'soundOff'} size={20} />
      {/* the word makes the button's purpose obvious where there's room */}
      <span className="text-xs font-semibold sm:hidden lg:inline">{on ? 'Sound on' : 'Sound off'}</span>
    </button>
  )
}
