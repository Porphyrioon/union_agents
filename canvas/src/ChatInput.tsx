import { useState } from 'react'
import { Send } from 'lucide-react'

interface ChatInputProps {
  onSend: (message: string) => void
  ***REMOVED***d?: boolean
  placeholder?: string
}

export function ChatInput({ onSend, ***REMOVED***d, placeholder }: ChatInputProps) {
  const [value, setValue] = useState('')

  const handleSend = () => {
    const trimmed = value.trim()
    if (!trimmed || ***REMOVED***d) return
    onSend(trimmed)
    setValue('')
  }

  return (
    <div className="chat-input-bar">
      <input
        className="chat-input"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && handleSend()}
        placeholder={placeholder ?? '和 Leader 讨论...'}
        ***REMOVED***d={***REMOVED***d}
      />
      <button
        className="chat-send-btn"
        onClick={handleSend}
        ***REMOVED***d={***REMOVED***d || !value.trim()}
      >
        <Send size={18} />
      </button>
    </div>
  )
}

