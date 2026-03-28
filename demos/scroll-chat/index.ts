import { createScheduler, onFontsReady, createEventQueue } from '../../shared/scheduler.ts'
import { createToggle, createButton, createToolbar } from '../../shared/controls.ts'
import { createStats } from '../../shared/stats.ts'
import { prepare, layout } from '../../shared/layout-utils.ts'
import type { PreparedText } from '@chenglou/pretext'

// ---------------------------------------------------------------------------
// Message corpus — ~40 varied texts
// ---------------------------------------------------------------------------
const MESSAGE_POOL: string[] = [
  // Short
  'lol',
  'ok',
  'sounds good 👍',
  'yep!',
  '???',
  'haha nice',
  'omw',
  'kk',
  'brb',
  'thx',
  '🔥🔥🔥',
  'np',
  // Medium
  'Hey, have you seen the new pretext library? It\'s pretty amazing for text measurement.',
  'Yeah I was just looking at it. The two-phase approach is clever.',
  'The prepare() step does all the expensive work, then layout() is basically free.',
  'We should use it for the virtual list in our app. Would save a ton of DOM reads.',
  'Totally. I benchmarked it — 500 items in under a millisecond for the layout phase.',
  'That\'s wild. What about CJK text? Does it handle line-breaking correctly?',
  'Yep, full Unicode support including CJK, Arabic, and emoji sequences.',
  'Nice. I\'ll set up a prototype this afternoon and share it on the PR.',
  'Can you also check how it handles long URLs? Those always break our layout.',
  'Sure thing. I\'ll add some edge cases with https://example.com/really/long/path/to/resource?query=value too.',
  'Don\'t forget to test with the custom fonts — last time we had issues with font metrics.',
  'Good call. I\'ll make sure to await document.fonts.ready before measuring.',
  // Long / multi-line
  'So here\'s what I\'m thinking for the architecture:\n\n1. Prepare all text upfront when data loads\n2. Cache the prepared handles in a Map\n3. Use layout() for height predictions in the virtual scroller\n4. Only create DOM nodes for visible items\n\nThis should give us O(1) scroll-to-index and smooth scrolling even with 10k+ items.',
  'I ran into an interesting edge case with the balanced text algorithm. When the container is exactly wide enough for one line, findBalancedWidth returns the same width. But if you add one more character, it suddenly snaps to a much wider balanced width. We might want to add a threshold.',
  'Here\'s the code snippet I was talking about:\n\nconst prepared = prepare(text, font)\nconst { height } = layout(prepared, maxWidth, lineHeight)\n\nThat\'s it — two lines and you have the exact pixel height without touching the DOM. 🎉',
  'The performance numbers are really impressive:\n- prepare(): ~19ms for 500 items (one-time cost)\n- layout(): ~0.09ms for 500 items (per-reflow)\n- That\'s a 480x speedup over DOM measurement\n- Memory overhead is minimal since we reuse the canvas context',
  'I just pushed a fix for the scroll anchoring bug. The issue was that we were reading scrollTop AFTER inserting nodes, which triggered a forced reflow. Now we capture it before insertion and add the predicted height delta. Zero layout thrashing! 💪',
  'Quick question — does anyone know why Safari reports different font metrics than Chrome for system fonts? I\'m seeing a 2px discrepancy in line height for "Helvetica Neue" at 14px. Might need to add a platform-specific adjustment.',
  // CJK
  '这个文本测量库真的很强大，支持中日韩文字的自动换行，包括标点挤压和禁则处理。',
  '日本語のテキストレイアウトも正確に処理できます。行末の禁則文字も適切に扱われます。',
  '한국어 텍스트도 정확하게 측정됩니다. 단어 단위로 줄바꿈이 이루어집니다.',
  // Arabic (RTL)
  'مكتبة قياس النص هذه تدعم النصوص ثنائية الاتجاه بشكل كامل، بما في ذلك العربية والعبرية.',
  // Emoji-heavy
  'The new release is out! 🎉🚀✨ Check the changelog for all the goodies 🍬🎁📦',
  'Status update:\n✅ Text measurement — done\n✅ Line breaking — done\n✅ Height prediction — done\n⬜ Scroll anchoring — in progress\n⬜ Virtual list — next up',
  // Code-heavy
  'Try this one-liner: `Array.from({length: 20}, (_, i) => prepare(texts[i], font))` — prepares 20 texts in a batch. Super clean.',
  'The API is dead simple:\n```\nprepare(text, font) → handle\nlayout(handle, width, lineHeight) → { height, lineCount }\n```\nNo DOM, no reflows, no nonsense.',
  // URL-heavy
  'Check the docs at https://github.com/chenglou/pretext — the README has great examples and benchmarks. Also see the blog post at https://example.com/pretext-deep-dive for implementation details.',
  'Bug report: rendering glitches when container width < 50px. See screenshot at https://screenshots.example.com/bug-42/narrow-container.png — the text overflows instead of wrapping.',
  // Conversational filler
  'Hmm, let me think about that for a sec…',
  'Wait, actually — I just realized something. The height prediction already accounts for padding, right? Or do we need to add that manually?',
  'Great catch! We need to add padding + border manually since pretext only measures text content height.',
  'Alright team, let\'s sync up tomorrow at 10am. I\'ll have the prototype ready by then. 🙌',
]

const SENDERS = ['Alice', 'Bob']
const FONT = '14px "Helvetica Neue", Helvetica, Arial, sans-serif'
const LINE_HEIGHT = 20
const BUBBLE_H_PAD = 12 * 2 // 12px left + 12px right
const BUBBLE_V_PAD = 8 * 2  // 8px top + 8px bottom
const META_HEIGHT = 18       // sender name + timestamp line height

// ---------------------------------------------------------------------------
// Generate 500 messages
// ---------------------------------------------------------------------------
interface ChatMessage {
  id: number
  text: string
  sender: string
  side: 'sent' | 'received'
  time: string
  prepared: PreparedText | null
}

function generateMessages(count: number): ChatMessage[] {
  const msgs: ChatMessage[] = []
  for (let i = 0; i < count; i++) {
    const text = MESSAGE_POOL[i % MESSAGE_POOL.length]
    const side: 'sent' | 'received' = i % 2 === 0 ? 'received' : 'sent'
    const sender = side === 'sent' ? SENDERS[1] : SENDERS[0]
    const hour = 9 + Math.floor(i / 20)
    const min = (i * 3) % 60
    const time = `${hour % 24}:${String(min).padStart(2, '0')}`
    msgs.push({ id: i, text, sender, side, time, prepared: null })
  }
  return msgs
}

const allMessages = generateMessages(500)

// ---------------------------------------------------------------------------
// DOM references
// ---------------------------------------------------------------------------
const chat = document.getElementById('chat') as HTMLDivElement
const messagesEl = document.getElementById('messages') as HTMLDivElement
const loadBtn = document.getElementById('load-btn') as HTMLButtonElement
const toolbarMount = document.getElementById('toolbar-mount') as HTMLDivElement
const statsMount = document.getElementById('stats-mount') as HTMLDivElement

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let anchored = true
let nextLoadEnd = 450 // next batch loads messages [nextLoadEnd-20 .. nextLoadEnd-1]
let messagesLoaded = 50
let lastPredictedHeight = 0
let lastAnchorCorrection = 0

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------
const toggle = createToggle({
  labelA: 'Anchored',
  labelB: 'Broken (no anchor)',
  onChange: (active) => {
    anchored = !active // active=true means B is selected (Broken)
    scheduler.schedule()
  },
})

const loadEarlierBtn = createButton('↑ Load 20 earlier', () => {
  eq.events.loadEarlier = true
  scheduler.schedule()
})

const toolbar = createToolbar(toggle.element, loadEarlierBtn)
toolbarMount.appendChild(toolbar)

// Hide the inline load button — we use the toolbar one
loadBtn.style.display = 'none'

const stats = createStats([
  'Messages loaded',
  'Predicted height',
  'Anchor correction',
])
statsMount.appendChild(stats.element)

// ---------------------------------------------------------------------------
// Scheduler + event queue
// ---------------------------------------------------------------------------
const eq = createEventQueue({ loadEarlier: false })

const scheduler = createScheduler((_now) => {
  const events = eq.drain()

  if (events.loadEarlier) {
    loadEarlierMessages()
  }

  updateStats()
})

// ---------------------------------------------------------------------------
// Prepare all texts upfront
// ---------------------------------------------------------------------------
function prepareAll(): void {
  for (const msg of allMessages) {
    msg.prepared = prepare(msg.text, FONT)
  }
}

// ---------------------------------------------------------------------------
// Predict the total pixel height of a batch of messages
// ---------------------------------------------------------------------------
function predictBatchHeight(msgs: ChatMessage[]): number {
  const chatWidth = chat.clientWidth
  const bubbleContentWidth = chatWidth * 0.75 - BUBBLE_H_PAD

  let total = 0
  for (const msg of msgs) {
    if (!msg.prepared) continue
    const result = layout(msg.prepared, bubbleContentWidth, LINE_HEIGHT)
    const bubbleHeight = result.height + BUBBLE_V_PAD
    // Each message group: meta line + bubble + margin-bottom (8px)
    total += META_HEIGHT + bubbleHeight + 8 + 2 // 2px gap
  }
  return total
}

// ---------------------------------------------------------------------------
// Create a DOM node for a single message
// ---------------------------------------------------------------------------
function createMessageNode(msg: ChatMessage): HTMLElement {
  const group = document.createElement('div')
  group.className = `msg-group ${msg.side}`
  group.dataset.msgId = String(msg.id)

  const meta = document.createElement('div')
  meta.className = 'msg-meta'
  meta.textContent = `${msg.sender} · ${msg.time}`

  const bubble = document.createElement('div')
  bubble.className = 'msg-bubble'
  bubble.textContent = msg.text

  group.appendChild(meta)
  group.appendChild(bubble)
  return group
}

// ---------------------------------------------------------------------------
// Render the initial batch (messages 450–499)
// ---------------------------------------------------------------------------
function renderInitial(): void {
  const fragment = document.createDocumentFragment()
  for (let i = 450; i < 500; i++) {
    fragment.appendChild(createMessageNode(allMessages[i]))
  }
  messagesEl.appendChild(fragment)

  // Scroll to bottom
  chat.scrollTop = chat.scrollHeight
}

// ---------------------------------------------------------------------------
// Load 20 earlier messages
// ---------------------------------------------------------------------------
function loadEarlierMessages(): void {
  if (nextLoadEnd <= 0) return

  const start = Math.max(0, nextLoadEnd - 20)
  const batch = allMessages.slice(start, nextLoadEnd)

  if (anchored) {
    // 1. Predict total height of new messages (no DOM reads)
    const predictedHeight = predictBatchHeight(batch)
    lastPredictedHeight = predictedHeight

    // 2. Capture current scroll position
    const oldScrollTop = chat.scrollTop

    // 3. Insert new message nodes at the top
    const fragment = document.createDocumentFragment()
    for (const msg of batch) {
      fragment.appendChild(createMessageNode(msg))
    }
    messagesEl.insertBefore(fragment, messagesEl.firstChild)

    // 4. Adjust scrollTop by predicted height — zero visual jump
    chat.scrollTop = oldScrollTop + predictedHeight

    // 5. Measure actual height for stats (optional verification)
    const actualHeight = chat.scrollHeight - (chat.scrollHeight - chat.scrollTop - chat.clientHeight) - chat.scrollTop + predictedHeight
    // Simpler: measure the actual inserted nodes
    let actualMeasured = 0
    for (let i = 0; i < batch.length; i++) {
      const node = messagesEl.children[i] as HTMLElement
      actualMeasured += node.offsetHeight + 8 + 2 // margin + gap
    }
    lastAnchorCorrection = Math.round(actualMeasured - predictedHeight)

    // Fine-tune if there's a discrepancy
    if (lastAnchorCorrection !== 0) {
      chat.scrollTop = oldScrollTop + actualMeasured
    }
  } else {
    // Broken mode: just insert without scroll adjustment
    lastPredictedHeight = 0
    lastAnchorCorrection = 0

    const fragment = document.createDocumentFragment()
    for (const msg of batch) {
      fragment.appendChild(createMessageNode(msg))
    }
    messagesEl.insertBefore(fragment, messagesEl.firstChild)
  }

  nextLoadEnd = start
  messagesLoaded += batch.length

  // Disable button if no more messages
  if (nextLoadEnd <= 0) {
    loadEarlierBtn.setAttribute('disabled', '')
    const inlineBtn = document.getElementById('load-btn')
    if (inlineBtn) inlineBtn.setAttribute('disabled', '')
  }
}

// ---------------------------------------------------------------------------
// Update stats display
// ---------------------------------------------------------------------------
function updateStats(): void {
  stats.update({
    'Messages loaded': `${messagesLoaded} / 500`,
    'Predicted height': anchored ? `${Math.round(lastPredictedHeight)}px` : '—',
    'Anchor correction': anchored ? `${lastAnchorCorrection}px` : '—',
  })
}

// ---------------------------------------------------------------------------
// Inline load button (top of chat) as alternative trigger
// ---------------------------------------------------------------------------
const loadEarlierMount = document.getElementById('load-earlier-mount') as HTMLDivElement
loadEarlierMount.addEventListener('click', () => {
  eq.events.loadEarlier = true
  scheduler.schedule()
})

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
onFontsReady(scheduler)

document.fonts.ready.then(() => {
  prepareAll()
  renderInitial()
  updateStats()
})
