import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { QuizAnswers } from '../logic/types'
import type { StringItem } from '../data/strings'
import { FINDER_STEPS, finderQuestion } from '../logic/makerFinder'
import QuizQuestion from './QuizQuestion'
import ProgressBar from './ProgressBar'
import CalculatingAnimation from './CalculatingAnimation'
import RecommendationResult from './RecommendationResult'
import { type QuizHistoryState, clearStoredQuiz, loadStoredQuiz, newRunId, readHistoryState, safeSessionStorage, saveStoredQuiz } from '../logic/quizSession'

type Phase = 'quiz' | 'calculating' | 'result'

// Product feedback: players should eventually be able to edit a single
// quiz answer without restarting entirely. Not built this phase (too
// risky to rush), but the existing shape already makes it a small,
// additive change later: `stepIndex`/`goToIndex()` already jump
// to an arbitrary index. A future "Edit an answer" entry point from the
// result page would just need to call goToIndex() with the target
// step's position in `steps` and set phase back to 'quiz' — no restructuring
// of the state model required.


interface StringFinderProps {
  onExit: () => void
  onCompare: () => void
  /** Defaults to the full static catalog when omitted — pass the live, Supabase-merged array from useStringPool() to reflect current stock. */
  pool?: StringItem[]
}

/**
 * Two questions, both answerable from manufacturer ratings. Racket and tension details are optional
 * and live on the result page.
 */
const STEPS: string[] = [...FINDER_STEPS]

export default function StringFinder({ onExit, onCompare, pool }: StringFinderProps) {
  // Restore only when this history entry is one of ours (reload, or Back-then-Forward into the quiz).
  // A fresh visit from the home page carries no marker and always starts clean.
  const [initial] = useState(() => {
    const entry = typeof window === 'undefined' ? undefined : readHistoryState(window.history.state)
    const stored = entry ? loadStoredQuiz(safeSessionStorage()) : undefined
    if (!entry || !stored || stored.runId !== entry.runId) {
      clearStoredQuiz(safeSessionStorage())
      return { runId: newRunId(), answers: {} as QuizAnswers, stepIndex: 0, phase: 'quiz' as Phase }
    }
    return { runId: stored.runId, answers: stored.answers, stepIndex: entry.stepIndex, phase: entry.phase as Phase }
  })
  const [runId, setRunId] = useState(initial.runId)
  const [answers, setAnswers] = useState<QuizAnswers>(initial.answers)
  const [stepIndex, setStepIndex] = useState(initial.stepIndex)
  const [phase, setPhase] = useState<Phase>(initial.phase)
  const [direction, setDirection] = useState(1)

  // Mark the entry we were opened on as ours, so a reload restores it.
  useEffect(() => {
    const state: QuizHistoryState = { smashQuiz: { stepIndex: initial.stepIndex, phase: initial.phase === 'result' ? 'result' : 'quiz', runId: initial.runId } }
    window.history.replaceState(state, '', window.location.href)
  }, [initial])

  useEffect(() => {
    saveStoredQuiz(safeSessionStorage(), { runId, answers })
  }, [runId, answers])

  // Browser Back / Forward (incl. the Android back gesture) move between questions.
  useEffect(() => {
    function onPopState(e: PopStateEvent) {
      const entry = readHistoryState(e.state)
      if (!entry) return // left the quiz entirely — App's hashchange handler takes over
      if (entry.runId !== runId) {
        // An entry from an earlier quiz run: its answers are gone, so show the start of the current run instead.
        window.history.replaceState({ smashQuiz: { stepIndex: 0, phase: 'quiz', runId } } satisfies QuizHistoryState, '', window.location.href)
        setDirection(-1)
        setPhase('quiz')
        setStepIndex(0)
        return
      }
      setDirection(entry.stepIndex < stepIndex || entry.phase === 'quiz' ? -1 : 1)
      setPhase(entry.phase)
      setStepIndex(entry.stepIndex)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [stepIndex, runId])

  const currentStepId = STEPS[Math.min(stepIndex, STEPS.length - 1)]

  function pushEntry(next: Omit<QuizHistoryState['smashQuiz'], 'runId'>, forRun: string = runId) {
    const state: QuizHistoryState = { smashQuiz: { ...next, runId: forRun } }
    window.history.pushState(state, '', window.location.href)
  }

  function advance(fromIndex: number) {
    setDirection(1)
    if (fromIndex + 1 >= STEPS.length) {
      pushEntry({ stepIndex: fromIndex, phase: 'result' })
      setPhase('calculating')
    } else {
      pushEntry({ stepIndex: fromIndex + 1, phase: 'quiz' })
      setStepIndex(fromIndex + 1)
    }
  }

  /** Single-select: replace the answer and auto-advance. Multi-select: toggle within the array and wait for an explicit Continue. */
  function handleToggle(questionId: string, optionId: string) {
    const question = finderQuestion(questionId)
    const maxSelect = question?.maxSelect

    if (maxSelect == null) {
      const nextAnswers: QuizAnswers = { ...answers, [questionId]: optionId }
      setAnswers(nextAnswers)
      const from = stepIndex
      // just long enough to see your choice light up — controls stay crisp (stop-motion is for the playful bits only)
      window.setTimeout(() => advance(from), 110)
      return
    }

    setAnswers((prev) => {
      const current = ((prev as Record<string, unknown>)[questionId] as string[] | undefined) ?? []
      let next: string[]
      if (current.includes(optionId)) {
        next = current.filter((id) => id !== optionId)
      } else if (current.length < maxSelect) {
        next = [...current, optionId]
      } else {
        next = current
      }
      return { ...prev, [questionId]: next }
    })
  }

  /** Skip = no preference for this question: the answer is cleared and counts as neutral. */
  function handleSkip(questionId: string) {
    const next: QuizAnswers = { ...answers, [questionId]: undefined }
    setAnswers(next)
    advance(stepIndex)
  }

  function handleContinue() {
    advance(stepIndex)
  }

  /** The on-screen Back button uses the same history as the browser's, so both always agree. */
  function handleBack() {
    window.history.back()
  }

  function handleExit() {
    clearStoredQuiz(safeSessionStorage())
    onExit()
  }

  function restart() {
    clearStoredQuiz(safeSessionStorage())
    const fresh = newRunId()
    setRunId(fresh)
    setAnswers({})
    setStepIndex(0)
    setPhase('quiz')
    pushEntry({ stepIndex: 0, phase: 'quiz' }, fresh)
    window.scrollTo({ top: 0 })
  }

  if (phase === 'calculating') {
    return (
      <div className="max-w-2xl mx-auto px-4">
        <CalculatingAnimation onDone={() => setPhase('result')} />
      </div>
    )
  }

  if (phase === 'result') {
    return (
      <div className="px-4">
        <RecommendationResult
          answers={answers}
          onChangeAnswers={setAnswers}
          onRetake={restart}
          onCompare={onCompare}
          pool={pool}
        />
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto px-4">
      <div className="flex items-center justify-between mb-6">
        <button
          type="button"
          onClick={stepIndex === 0 ? handleExit : handleBack}
          className="focus-ring text-sm font-semibold text-ink-700/70 dark:text-shuttle-100/70 hover:text-ink-900 dark:hover:text-shuttle-50 flex items-center gap-1 cursor-pointer"
        >
          {stepIndex === 0 ? '← Exit' : '← Back'}
        </button>
        {/* always visible, no scrolling: skip = no preference for this question */}
        <button
          type="button"
          onClick={() => handleSkip(currentStepId)}
          className="focus-ring text-sm font-semibold text-ink-700/80 dark:text-shuttle-100/80 hover:text-ink-900 dark:hover:text-shuttle-50 cursor-pointer"
        >
          Skip →
        </button>
      </div>

      <ProgressBar step={stepIndex} total={STEPS.length} />

      <div className="mt-8 min-h-[420px]">
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={currentStepId}
            custom={direction}
            initial={{ opacity: 0, x: direction * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -24, transition: { duration: 0.09, ease: 'easeIn' } }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            <StepContent stepId={currentStepId} answers={answers} onToggle={handleToggle} onContinue={handleContinue} />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

interface StepContentProps {
  stepId: string
  answers: QuizAnswers
  onToggle: (questionId: string, optionId: string) => void
  onContinue: () => void
}

function StepContent({ stepId, answers, onToggle, onContinue }: StepContentProps) {
  const question = finderQuestion(stepId)
  if (!question) return null

  const raw = (answers as Record<string, unknown>)[stepId]
  const isMulti = question.maxSelect != null
  const selected: string[] = isMulti ? ((raw as string[] | undefined) ?? []) : raw ? [raw as string] : []

  return (
    <div>
      <QuizQuestion question={question} selected={selected} onToggle={(optionId) => onToggle(stepId, optionId)} />
      {isMulti && <ContinueButton onClick={onContinue} disabled={selected.length === 0} selectedCount={selected.length} />}
    </div>
  )
}

function ContinueButton({ onClick, disabled, selectedCount, label }: { onClick: () => void; disabled?: boolean; selectedCount?: number; label?: string }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 mt-6 px-4 py-3 bg-gradient-to-t from-shuttle-50 via-shuttle-50/95 to-shuttle-50/0 dark:from-[#1e201f] dark:via-[#1e201f]/95 dark:to-[#1e201f]/0 sm:static sm:mx-0 sm:p-0 sm:bg-none">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="focus-ring w-full sm:w-auto rounded-full bg-shuttle-500 hover:bg-shuttle-600 disabled:opacity-40 disabled:cursor-not-allowed text-court-900 font-bold px-6 py-3 transition-colors cursor-pointer"
      >
        {label ?? `Continue${selectedCount ? ` (${selectedCount} selected)` : ''}`}
      </button>
    </div>
  )
}
