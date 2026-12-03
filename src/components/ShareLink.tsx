import { useState } from 'react'
import { Button } from './ui'

/** A link with Copy (and Share where the device has a share sheet). */
export function ShareLink({ url, text }: { url: string; text: string }) {
  const [copied, setCopied] = useState(false)
  const canShare = typeof navigator.share === 'function'

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      // Older browsers or no permission: fall back to selecting the field so the player can copy it.
      document.getElementById('share-url')?.focus()
      return
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <input
        id="share-url"
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        aria-label="Challenge link"
        className="min-w-0 flex-1 rounded-xl bg-slate-950/80 px-3 py-2.5 font-mono text-xs text-sky-200 ring-1 ring-white/10 outline-none focus:ring-2 focus:ring-sky-400"
      />
      <div className="flex gap-2">
        <Button variant="primary" onClick={copy} className="flex-1 sm:flex-none">
          {copied ? '✓ Copied' : '📋 Copy link'}
        </Button>
        {canShare && (
          <Button onClick={() => navigator.share({ title: 'Flags of the World', text, url }).catch(() => {})} className="flex-1 sm:flex-none">
            Share…
          </Button>
        )}
      </div>
    </div>
  )
}
