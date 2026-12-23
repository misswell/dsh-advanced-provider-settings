// Use the width DSH already measures for each pane, including split views.
// Leave room for the native 32px chat padding, timeline and scrollbar.
function installFullWidth(ctx, config) {
  if (typeof document === 'undefined') return
  ctx.effect(() => {
    const style = document.createElement('style')
    style.textContent = `
      [data-conversation-content]:not([data-conversation-variant="embedded"]) {
        --dsh-chat-user-width: max(0px, calc(var(--dsh-conversation-column-width) - 80px)) !important;
      }
      [data-conversation-content]:not([data-conversation-variant="embedded"]) > [data-width-handle] {
        display: none !important;
      }
    `
    const preference = config?.fullWidthConversation
    const sync = () => {
      if (preference?.getSnapshot() === false) style.remove()
      else if (!style.isConnected) document.head.appendChild(style)
    }
    sync()
    const stop = preference?.subscribe(sync)
    return () => { stop?.(); style.remove() }
  }, 'workspace-extensions: full width conversation')
}
