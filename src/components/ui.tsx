import { ChevronDown, RefreshCw, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { siteContent } from '../content/siteContent'

export function Skeleton({ height = 20, width = '100%', className = '' }: { height?: number; width?: string | number; className?: string }) {
  return (
    <span
      className={`ui-skeleton ${className}`}
      style={{ height, width }}
      aria-hidden="true"
    />
  )
}

export function SkeletonGrid({ count = 3 }: { count?: number }) {
  return (
    <div className="pg-grid" role="status" aria-live="polite" aria-label={siteContent.states.loading}>
      {Array.from({ length: count }).map((_, index) => (
        <div className="pg-card ui-skeleton-card" key={index}>
          <Skeleton height={22} width="60%" />
          <Skeleton height={14} width="100%" />
          <Skeleton height={14} width="82%" />
          <Skeleton height={28} width="38%" />
        </div>
      ))}
    </div>
  )
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="ui-empty-state" role="status">
      <h3>{title}</h3>
      <p>{description}</p>
      {action && <div className="ui-empty-action">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry, isWaking = false }: { message: string; onRetry?: () => void; isWaking?: boolean }) {
  return (
    <div className={`ui-error-state ${isWaking ? 'is-waking' : ''}`} role="alert">
      <p>{message}</p>
      {onRetry && (
        <button className="button button-secondary" type="button" onClick={onRetry}>
          <RefreshCw size={15} /> {siteContent.states.retry}
        </button>
      )}
    </div>
  )
}

export function WakingNotice({ visible }: { visible: boolean }) {
  if (!visible) return null
  return (
    <div className="ui-waking-banner" role="status" aria-live="polite">
      {siteContent.states.waking}
    </div>
  )
}

export function Accordion({ items }: { items: { id: string; question: string; answer: string }[] }) {
  const [openId, setOpenId] = useState<string | null>(items[0]?.id ?? null)
  return (
    <div className="ui-accordion">
      {items.map((item) => {
        const isOpen = openId === item.id
        const panelId = `faq-panel-${item.id}`
        const buttonId = `faq-btn-${item.id}`
        return (
          <div className={`ui-accordion-item ${isOpen ? 'is-open' : ''}`} key={item.id}>
            <h3>
              <button
                id={buttonId}
                type="button"
                className="ui-accordion-trigger"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenId(isOpen ? null : item.id)}
              >
                <span>{item.question}</span>
                <ChevronDown size={18} aria-hidden="true" />
              </button>
            </h3>
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              hidden={!isOpen}
              className="ui-accordion-panel"
            >
              <p>{item.answer}</p>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function Modal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: React.ReactNode
}) {
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null
  return (
    <div
      className="ui-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="ui-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="ui-modal-header">
          <h2 id={titleId}>{title}</h2>
          <button
            ref={closeRef}
            className="ui-modal-close"
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>
        <div className="ui-modal-body">{children}</div>
      </div>
    </div>
  )
}
