'use client'

import { useState, useRef, useEffect, FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Send, Sparkles, ArrowLeft, Zap, LayoutDashboard, FileText } from 'lucide-react'
import { MindScoreAILogo } from '@/components/MindScoreAILogo'
import { getWalletAddress } from '@/lib/blockchain'
import { ensureAnonymousProfile, spendTokens } from '@/lib/api'
import { useRouter } from 'next/navigation'
import { ReportModal } from '@/components/ReportModal'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
}

interface AssessmentQuestion {
  id: string
  order: number
  question: string
  inputType: string
  category?: string
  reverse?: boolean
  scale?: { value: number; label: string; description?: string }[]
  options?: string[]
}

interface AssessmentAnswer {
  questionId: string
  category?: string
  reverse?: boolean
  question: string
  answer: string
}


const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL
const ASSESSMENT_SESSION_KEY = 'msai_assessment_session_v2'
const PROGRESS_SESSION_KEY = 'msai_assessment_progress_v2'

function todayKey() {
  return new Date().toISOString().slice(0, 10)
}

function loadStoredQuestions() {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(ASSESSMENT_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed?.date !== todayKey()) return null
    if (!Array.isArray(parsed?.questions) || parsed.questions.length !== 15) return null
    return parsed.questions as AssessmentQuestion[]
  } catch {
    return null
  }
}

function storeQuestions(questions: AssessmentQuestion[]) {
  if (typeof window === 'undefined') return
  localStorage.setItem(
    ASSESSMENT_SESSION_KEY,
    JSON.stringify({ date: todayKey(), questions })
  )
}

function clearStoredQuestions() {
  if (typeof window === 'undefined') return
  localStorage.removeItem(ASSESSMENT_SESSION_KEY)
}

const FREQUENCY_SCALE = [
  { value: 1, label: 'Not at all', description: 'Did not experience this today' },
  { value: 2, label: 'Rarely', description: 'Happened once or very briefly' },
  { value: 3, label: 'Sometimes', description: 'Happened occasionally during the day' },
  { value: 4, label: 'Often', description: 'Happened multiple times or for long periods' },
  { value: 5, label: 'Almost always', description: 'Happened most of the day or continuously' },
]

const SLEEP_SCALE = [
  { value: 1, label: 'Very poor', description: 'Sleep was very disturbed or insufficient' },
  { value: 2, label: 'Poor', description: 'Sleep had multiple issues' },
  { value: 3, label: 'Fair', description: 'Sleep was average' },
  { value: 4, label: 'Good', description: 'Sleep was mostly restful' },
  { value: 5, label: 'Excellent', description: 'Sleep felt fully restorative' },
]

const FALLBACK_QUESTIONS: AssessmentQuestion[] = [
  { id: 'q001', order: 1, inputType: 'scale_1_5', question: 'I felt emotionally stable throughout most of today.', category: 'mood', reverse: false, scale: FREQUENCY_SCALE },
  { id: 'q011', order: 2, inputType: 'scale_1_5', question: 'I felt in control of the pressures I faced today.', category: 'stress', reverse: false, scale: FREQUENCY_SCALE },
  { id: 'q061', order: 3, inputType: 'scale_sleep_1_5', question: 'I woke up feeling refreshed this morning.', category: 'sleep', reverse: false, scale: SLEEP_SCALE },
  { id: 'q087', order: 4, inputType: 'scale_1_5', question: 'I had at least one meaningful social interaction today.', category: 'functioning', reverse: false, scale: FREQUENCY_SCALE },
  { id: 'q033', order: 5, inputType: 'scale_1_5', question: 'I had enough physical energy to complete my tasks today.', category: 'energy', reverse: false, scale: FREQUENCY_SCALE },
  { id: 'id_q22', order: 6, inputType: 'scale_1_5', question: 'I worried excessively about situations today.', category: 'anxiety', reverse: true, scale: FREQUENCY_SCALE },
  { id: 'id_q41', order: 7, inputType: 'scale_1_5', question: 'I felt motivated to start new tasks today.', category: 'motivation', reverse: false, scale: FREQUENCY_SCALE },
  { id: 'id_q53', order: 8, inputType: 'scale_1_5', question: 'I was able to focus on tasks without distraction today.', category: 'focus', reverse: false, scale: FREQUENCY_SCALE },
  { id: 'id_q71', order: 9, inputType: 'scale_1_5', question: 'I recovered quickly after facing difficulties today.', category: 'resilience', reverse: false, scale: FREQUENCY_SCALE },
  { id: 'id_q91', order: 10, inputType: 'scale_1_5', question: 'Overall, I felt mentally balanced today.', category: 'wellbeing', reverse: false, scale: FREQUENCY_SCALE },
  { id: 'id_q02', order: 11, inputType: 'scale_1_5', question: 'My mood shifted suddenly during the day.', category: 'mood', reverse: true, scale: FREQUENCY_SCALE },
  { id: 'id_q15', order: 12, inputType: 'scale_1_5', question: 'I felt tense in my body for most of the day.', category: 'stress', reverse: true, scale: FREQUENCY_SCALE },
  { id: 'id_q23', order: 13, inputType: 'scale_1_5', question: 'I felt a sense of inner restlessness today.', category: 'anxiety', reverse: true, scale: FREQUENCY_SCALE },
  { id: 'id_q32', order: 14, inputType: 'scale_1_5', question: 'I felt unusually tired despite normal activity today.', category: 'energy', reverse: true, scale: FREQUENCY_SCALE },
  { id: 'id_q44', order: 15, inputType: 'scale_1_5', question: 'I struggled to initiate even simple tasks today.', category: 'motivation', reverse: true, scale: FREQUENCY_SCALE },
]

function TypingIndicator() {
  return (
    <div className="flex gap-1 px-4 py-3">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="w-2 h-2 rounded-full bg-primary/60 animate-pulse"
          style={{ animationDelay: `${i * 150}ms` }}
        />
      ))}
    </div>
  )
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function extractNumber(value: string) {
  const match = value.match(/\d+(\.\d+)?/)
  return match ? Number(match[0]) : null
}

function buildScaleLines(question: AssessmentQuestion) {
  const scale = question.scale ?? (question.inputType === 'scale_sleep_1_5' ? SLEEP_SCALE : FREQUENCY_SCALE)
  return scale.map((item) => `${item.value} — ${item.label}`).join('\n')
}

function formatQuestionForChat(question: AssessmentQuestion) {
  if (!question.inputType.startsWith('scale')) return question.question
  return `${question.question}\n\nResponse Options:\n${buildScaleLines(question)}`
}

function buildEmpatheticReply(question: AssessmentQuestion, answer: string) {
  const lower = answer.toLowerCase()
  const n = extractNumber(answer)

  if (typeof n === 'number') {
    const normalized = Math.max(1, Math.min(5, n))
    const value = question.reverse ? 1 - (normalized - 1) / 4 : (normalized - 1) / 4

    if (question.category === 'mood') {
      if (value <= 0.35) return 'Thanks for sharing. It sounds like today felt heavy, and naming it matters.'
      if (value <= 0.65) return 'Thanks. It sounds like today had a mix of ups and downs.'
      return 'Glad to hear there were steadier moments today.'
    }

    if (question.category === 'stress') {
      if (value <= 0.35) return 'I hear the pressure felt strong today. That is important to capture.'
      if (value <= 0.65) return 'Noted. We will reflect this in your stress profile.'
      return 'Good to hear things felt more manageable today.'
    }

    if (question.category === 'sleep') {
      if (value <= 0.35) return 'Sleep quality sounds rough. That can affect mood and energy.'
      if (value <= 0.65) return 'Noted. Sleep seems mixed, which we will capture.'
      return 'Glad to hear your sleep felt more restorative.'
    }

    if (question.category === 'energy') {
      if (value <= 0.35) return 'Thanks for sharing. Energy sounds low today.'
      if (value <= 0.65) return 'Noted. Energy seems variable today.'
      return 'Good to hear you had steadier energy today.'
    }
  }

  if (lower.includes('overwhelm') || lower.includes('hopeless') || lower.includes('panic')) {
    return 'I hear how intense this feels. Thank you for sharing it so clearly.'
  }

  return 'Thank you, that is helpful context.'
}

function getAuthToken() {
  if (typeof window === 'undefined') return null
  return localStorage.getItem('authToken')
}

function buildAuthHeaders() {
  const token = getAuthToken()
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

export default function CheckInPage() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const [walletAddress, setWalletAddress] = useState<string | null>(null)
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([])
  const [answers, setAnswers] = useState<AssessmentAnswer[]>([])
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [assessmentReady, setAssessmentReady] = useState(false)
  const [assessmentComplete, setAssessmentComplete] = useState(false)
  const [awaitingProof, setAwaitingProof] = useState(false)
  const [pendingAnswers, setPendingAnswers] = useState<AssessmentAnswer[] | null>(null)
  const [proofFile, setProofFile] = useState<File | null>(null)
  const [proofUploading, setProofUploading] = useState(false)
  const [proofError, setProofError] = useState<string | null>(null)
  const [forceReport, setForceReport] = useState(false)
  const [showReportModal, setShowReportModal] = useState(false)
  const [currentReport, setCurrentReport] = useState<any>(null)
  const [nextRefreshAt, setNextRefreshAt] = useState<string | null | undefined>(undefined)
  const [loadingCooldown, setLoadingCooldown] = useState(true)
  const [now, setNow] = useState(new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    const checkCooldown = async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/api/prediction/probability`, {
          headers: buildAuthHeaders(),
          cache: 'no-store'
        })
        const data = await res.json()
        if (data.nextRefreshAvailableAt) {
          setNextRefreshAt(data.nextRefreshAvailableAt)
        } else {
          setNextRefreshAt(null)
        }
      } catch { 
        setNextRefreshAt(null)
      } finally {
        setLoadingCooldown(false)
      }
    }
    checkCooldown()
  }, [])
  const router = useRouter()
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const formRef = useRef<HTMLFormElement>(null)

  const progressPercent = questions.length > 0 ? Math.round(((currentQuestionIndex + 1) / questions.length) * 100) : 0
  const activeQuestion = questions[currentQuestionIndex]
  const inChatMode = assessmentComplete



  // Persist assessment progress dynamically automatically so it never resets mid-test
  useEffect(() => {
    if (questions.length > 0 && messages.length > 0) {
      localStorage.setItem(PROGRESS_SESSION_KEY, JSON.stringify({
        date: todayKey(),
        messages,
        answers,
        currentQuestionIndex,
        assessmentComplete
      }))
    }
  }, [messages, answers, currentQuestionIndex, assessmentComplete, questions])

  useEffect(() => {
    const address = getWalletAddress()
    if (address) setWalletAddress(address)
  }, [])

  // Check if we have an active, incomplete check-in session for today.
  // Locked state should NOT apply to mid-assessment refreshes.
  const hasIncompleteProgress = (() => {
    if (typeof window === 'undefined') return false
    const raw = localStorage.getItem(PROGRESS_SESSION_KEY)
    if (!raw) return false
    try {
      const p = JSON.parse(raw)
      return p.date === todayKey() && !p.assessmentComplete && p.messages?.length > 0
    } catch { return false }
  })()

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isTyping])

  const formatExistingReportMessage = (report: any) => {
    const createdAt = report?.createdAt ? new Date(report.createdAt).toLocaleDateString() : null
    const header = `Your latest report is already available${createdAt ? ` (created on ${createdAt})` : ''}.`
    const keyPoints = Array.isArray(report?.keyPoints)
      ? report.keyPoints
          .slice(0, 6)
          .map((kp: any) => `- ${kp.question}: ${kp.answer}`)
          .join('\n')
      : ''
    const weakPoint = report?.weakPoint?.label ? `Main focus: ${report.weakPoint.label}` : ''
    const improvement = report?.improvementQuestion ? `Next question: ${report.improvementQuestion}` : ''

    return [
      header,
      'If you want a fresh 15-question check-in, tap "Generate New Report" below.',
      `Summary: ${report?.summary || report?.simpleSummary || 'Report summary ready.'}`,
      weakPoint,
      improvement,
      keyPoints ? `Key Points:\n${keyPoints}` : '',
    ]
      .filter(Boolean)
      .join('\n\n')
  }

  useEffect(() => {
  const initAssessment = async () => {
    if (loadingCooldown) return 

    const isLocked = nextRefreshAt && now < new Date(nextRefreshAt)
    if (isLocked && !hasIncompleteProgress) return 

    try {
      await ensureAnonymousProfile()
    } catch {}

      const buildGreetingOnly = (count: number) => ([
        {
          id: 'init_1',
          role: 'assistant' as const,
          content:
            `Hi! I'm your Wellness Assistant. I'll ask you ${count} short questions to understand how you're feeling today and create your report.`,
        }
      ])

      const stored = loadStoredQuestions()
      
      const loadProgressIfPossible = () => {
        try {
          const rawProgress = localStorage.getItem(PROGRESS_SESSION_KEY)
          if (rawProgress) {
            const parsed = JSON.parse(rawProgress)
            if (parsed && parsed.date === todayKey() && Array.isArray(parsed.messages) && parsed.messages.length > 0) {
              setMessages(parsed.messages)
              setAnswers(parsed.answers || [])
              setCurrentQuestionIndex(parsed.currentQuestionIndex || 0)
              setAssessmentComplete(parsed.assessmentComplete || false)
              return true
            }
          }
        } catch { }
        return false
      }

      const getLatestReport = async () => {
        if (!BACKEND_URL) return null
        let address = walletAddress
        if (!address) address = getWalletAddress()
        
        try {
          const res = await fetch(`${BACKEND_URL}/api/assessment/report/latest`, {
            headers: {
              ...buildAuthHeaders(),
              ...(address ? { 'x-wallet-address': address } : {}),
            },
          })
          if (res.ok) return await res.json()
        } catch {}
        return null
      }

      const loadContentAndQuestions = async (loadedQ: AssessmentQuestion[]) => {
        if (!loadProgressIfPossible()) {
          const greeting = buildGreetingOnly(loadedQ.length)
          const latestReport = await getLatestReport()
          
          if (latestReport) {
            setMessages([...greeting, {
              id: `report_existing_${Date.now()}`,
              role: 'assistant',
              content: formatExistingReportMessage(latestReport),
            }])
            setCurrentReport(latestReport)
            setAssessmentComplete(true)
          } else {
            setMessages(greeting)
            // Keep assessmentComplete false so it's treated as a pending test
          }
        }
        setAssessmentReady(true)
      }

      if (stored) {
        setQuestions(stored)
        await loadContentAndQuestions(stored)
        return
      }

      if (!BACKEND_URL) {
        setQuestions(FALLBACK_QUESTIONS)
        storeQuestions(FALLBACK_QUESTIONS)
        await loadContentAndQuestions(FALLBACK_QUESTIONS)
        return
      }

      try {
        const res = await fetch(`${BACKEND_URL}/api/assessment/questions`)
        const data = await res.json()
        const loadedQuestions: AssessmentQuestion[] = Array.isArray(data?.questions) ? data.questions : FALLBACK_QUESTIONS

        setQuestions(loadedQuestions)
        storeQuestions(loadedQuestions)
        await loadContentAndQuestions(loadedQuestions)
      } catch {
        setQuestions(FALLBACK_QUESTIONS)
        storeQuestions(FALLBACK_QUESTIONS)
        await loadContentAndQuestions(FALLBACK_QUESTIONS)
      }
    }

    void initAssessment()
  }, [nextRefreshAt, hasIncompleteProgress, loadingCooldown, walletAddress])

  const startNewAssessment = async () => {
    clearStoredQuestions()
    localStorage.removeItem(PROGRESS_SESSION_KEY)
    setAssessmentComplete(false)
    setAssessmentReady(false)
    setMessages([])
    setAnswers([])
    setCurrentQuestionIndex(0)
    setForceReport(true)
    setCurrentReport(null)
    setShowReportModal(false)

    const buildIntro = (count: number, firstQuestion: AssessmentQuestion) => ([
      {
        id: 'init_1',
        role: 'assistant' as const,
        content:
          `Hi! I'm your Wellness Assistant. I'll ask you ${count} short questions to understand how you're feeling today and create your report.`,
      },
      {
        id: 'init_2',
        role: 'assistant' as const,
        content: `Q1/${count}: ${formatQuestionForChat(firstQuestion)}`,
      },
    ])

    if (!BACKEND_URL) {
      setQuestions(FALLBACK_QUESTIONS)
      storeQuestions(FALLBACK_QUESTIONS)
      setMessages(buildIntro(FALLBACK_QUESTIONS.length, FALLBACK_QUESTIONS[0]))
      setAssessmentReady(true)
      return
    }

    try {
      const res = await fetch(`${BACKEND_URL}/api/assessment/questions`)
      const data = await res.json()
      const loadedQuestions: AssessmentQuestion[] = Array.isArray(data?.questions) ? data.questions : FALLBACK_QUESTIONS
      setQuestions(loadedQuestions)
      storeQuestions(loadedQuestions)
      setMessages(buildIntro(loadedQuestions.length, loadedQuestions[0]))
    } catch {
      setQuestions(FALLBACK_QUESTIONS)
      storeQuestions(FALLBACK_QUESTIONS)
      setMessages(buildIntro(FALLBACK_QUESTIONS.length, FALLBACK_QUESTIONS[0]))
    } finally {
      setAssessmentReady(true)
    }
  }

  const handleGenerateReport = async (
    collectedAnswers: AssessmentAnswer[],
    proof?: { type: string; description?: string; fileUrl?: string; fileName?: string; mimeType?: string; size?: number }
  ) => {
    if (!BACKEND_URL) {
      setMessages((prev) => [
        ...prev,
        {
          id: `report_${Date.now()}`,
          role: 'assistant',
          content: 'Assessment completed. Backend URL is not configured, so report generation is unavailable.',
        },
      ])
      return
    }

    try {
      const res = await fetch(`${BACKEND_URL}/api/assessment/report`, {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          answers: collectedAnswers,
          walletAddress,
          proof: proof || null,
          force: forceReport,
        }),
      })
      const data = await res.json()

      if (res.status === 401) {
        throw new Error('Please create an anonymous profile before generating your report.')
      }

      if (res.status === 409 && data?.code === 'WALLET_REQUIRED') {
        throw new Error('Please connect your MetaMask wallet to generate a report.')
      }

      if (res.status === 429 && data?.code === 'REPORT_COOLDOWN') {
        setAssessmentComplete(true)
        throw new Error(`You can generate a new report after ${new Date(data.nextAllowedAt).toLocaleDateString()}.`)
      }

      if (res.status === 409 && data?.code === 'PROOF_REQUIRED') {
        setAwaitingProof(true)
        setPendingAnswers(collectedAnswers)
        setMessages((prev) => [
          ...prev,
          {
            id: `proof_${Date.now()}`,
            role: 'assistant',
            content:
              'Before creating a new report, please upload a progress update (for example: a doctor\'s note or any supporting document).',
          },
        ])
        return
      }

      if (!res.ok) {
        throw new Error(data?.message || 'Failed to generate report')
      }

      setCurrentReport(data)
      setShowReportModal(true)

      const categoryScores = data?.scoreBreakdown?.categoryScores || {}
      const formatScore = (value: number) => (Number.isFinite(value) ? (value * 4 + 1).toFixed(1) : 'N/A')

      const reportMessage =
        `Your wellness report is ready.\n\n` +
        `Risk Level: ${data.riskLevel}\n` +
        `Risk Score: ${data.riskScore}/100\n` +
        `${data?.probability ? `Market Confidence: ${Number(data.probability).toFixed(1)}%\n` : ''}` +
        `Scores (1-5): Mood ${formatScore(categoryScores.mood)} | Stress ${formatScore(categoryScores.stress)} | Sleep ${formatScore(categoryScores.sleep)}\n\n` +
        `Summary: ${data.summary}\n\n` +
        `Next Steps:\n- ${Array.isArray(data.recommendations) ? data.recommendations.join('\n- ') : 'Follow up with care team.'}\n\n` +
        `Doctor Handoff: ${data.doctorHandoffStatus}${
          data.riskLevel === 'high'
            ? '\nClinical priority is high. A professional follow-up is strongly recommended.'
            : ''
        }`

      setMessages((prev) => [
        ...prev,
        {
          id: `report_${Date.now()}`,
          role: 'assistant',
          content: reportMessage,
        },
      ])
      setAssessmentComplete(true)
      setForceReport(false)
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `report_error_${Date.now()}`,
          role: 'assistant',
          content: err instanceof Error ? err.message : 'Report generation failed. Please try again.',
        },
      ])
    }
  }

  const uploadProof = async (file: File) => {
    if (!BACKEND_URL) throw new Error('Backend URL is not configured.')
    const formData = new FormData()
    formData.append('proof', file)

    const res = await fetch(`${BACKEND_URL}/api/assessment/proof/upload`, {
      method: 'POST',
      headers: {
        ...(buildAuthHeaders().Authorization ? { Authorization: buildAuthHeaders().Authorization } : {}),
      },
      body: formData,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(data?.message || 'Proof upload failed.')
    }
    return data as { fileUrl: string; fileName: string; mimeType: string; size: number }
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const hasInput = input.trim().length > 0
    if (isTyping || !assessmentReady || (!inChatMode && questions.length === 0)) return
    if (!hasInput && !(awaitingProof && proofFile)) return

    if (awaitingProof && pendingAnswers) {
      if (!proofFile) {
        setProofError('Please upload a proof file to continue.')
        return
      }
      setInput('')
      setIsTyping(true)
      setProofError(null)
      try {
        setProofUploading(true)
        const uploaded = await uploadProof(proofFile)
        await handleGenerateReport(pendingAnswers, {
          type: 'file',
          description: uploaded.fileName,
          fileUrl: uploaded.fileUrl,
          fileName: uploaded.fileName,
          mimeType: uploaded.mimeType,
          size: uploaded.size,
        })
      } catch (err) {
        setProofError(err instanceof Error ? err.message : 'Failed to upload proof.')
      } finally {
        setProofUploading(false)
      }
      setIsTyping(false)
      setAwaitingProof(false)
      setPendingAnswers(null)
      return
    }

    if (inChatMode) {

      const userMessage: Message = {
        id: Date.now().toString(),
        role: 'user',
        content: input.trim(),
      }

      setMessages((prev) => [...prev, userMessage])
      setInput('')
      setIsTyping(true)

      if (!BACKEND_URL) {
        setMessages((prev) => [
          ...prev,
          {
            id: `chat_fallback_${Date.now()}`,
            role: 'assistant',
            content: 'Thanks for sharing. Please keep tracking your progress, and ask anytime.',
          },
        ])
        setIsTyping(false)
        return
      }

      try {
        const res = await fetch(`${BACKEND_URL}/api/blockchain/analyze`, {
          method: 'POST',
          headers: buildAuthHeaders(),
          body: JSON.stringify({ message: userMessage.content }),
        })
        const data = await res.json().catch(() => ({}))
        const reply = data?.analysis || 'Thanks for sharing. What would you like to focus on next?'
        setMessages((prev) => [
          ...prev,
          {
            id: `chat_reply_${Date.now()}`,
            role: 'assistant',
            content: reply,
          },
        ])
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `chat_reply_error_${Date.now()}`,
            role: 'assistant',
            content: err instanceof Error ? err.message : 'Unable to respond right now.',
          },
        ])
      } finally {
        setIsTyping(false)
      }
      return
    }

    const userAnswer = input.trim()
    const activeQuestion = questions[currentQuestionIndex]

    // Smart detection: Is this a question to the AI instead of an answer?
    const isUserAskingAQuestion = 
      userAnswer.includes('?') || 
      userAnswer.toLowerCase().startsWith('what') || 
      userAnswer.toLowerCase().startsWith('how') || 
      userAnswer.length > 50;

    if (isUserAskingAQuestion) {
      const userMessage: Message = {
        id: Date.now().toString(),
        role: 'user',
        content: userAnswer,
      }
      setMessages((prev) => [...prev, userMessage])
      setInput('')
      setIsTyping(true)

      try {
        const res = await fetch(`${BACKEND_URL}/api/blockchain/analyze`, {
          method: 'POST',
          headers: buildAuthHeaders(),
          body: JSON.stringify({ message: userMessage.content }),
        })
        const data = await res.json().catch(() => ({}))
        const reply = data?.analysis || 'I hear you. Let us get back to your check-in: ' + activeQuestion.question
        
        setMessages((prev) => [
          ...prev, 
          { id: `chat_inter_reply_${Date.now()}`, role: 'assistant', content: reply },
          { id: `return_to_q_${Date.now()}`, role: 'assistant', content: `Continuing... Q${currentQuestionIndex + 1}/${questions.length}: ${formatQuestionForChat(activeQuestion)}` }
        ])
      } catch (err) {
        setMessages((prev) => [...prev, { id: `err_${Date.now()}`, role: 'assistant', content: 'I am here. Let us continue with your check-in.' }])
      } finally {
        setIsTyping(false)
      }
      return
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: userAnswer,
    }

    const updatedAnswers: AssessmentAnswer[] = [
      ...answers,
      {
        questionId: activeQuestion.id,
        category: activeQuestion.category,
        reverse: activeQuestion.reverse,
        question: activeQuestion.question,
        answer: userAnswer,
      },
    ]

    setMessages((prev) => [...prev, userMessage])
    setAnswers(updatedAnswers)
    setInput('')
    setIsTyping(true)

    const nextIndex = currentQuestionIndex + 1

    if (nextIndex < questions.length) {
      setCurrentQuestionIndex(nextIndex)
      const empathy = buildEmpatheticReply(activeQuestion, userAnswer)
      setMessages((prev) => [...prev, { id: `ack_${Date.now()}`, role: 'assistant', content: empathy }])
      await sleep(850)
      setMessages((prev) => [
        ...prev,
        {
          id: `q_${Date.now()}`,
          role: 'assistant',
          content: `Q${nextIndex + 1}/${questions.length}: ${formatQuestionForChat(questions[nextIndex])}`,
        },
      ])
      await sleep(450)
      setIsTyping(false)
      inputRef.current?.focus()
      return
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `done_${Date.now()}`,
        role: 'assistant',
        content: 'Thank you. Your answers are complete. Generating your report now...',
      },
    ])

    await handleGenerateReport(updatedAnswers)
    await sleep(900)
    setIsTyping(false)
  }

// Removed as per request to remove header buttons

  if (loadingCooldown) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-background z-[100] space-y-4">
        <MindScoreAILogo className="w-12 h-12 animate-bounce opacity-40" />
        <p className="text-xs text-muted-foreground animate-pulse uppercase tracking-[0.3em]">Synching Session State...</p>
      </div>
    )
  }

  const currentScale = activeQuestion?.scale || (activeQuestion?.inputType === 'scale_sleep_1_5' ? SLEEP_SCALE : activeQuestion?.inputType === 'scale_1_5' ? FREQUENCY_SCALE : [])
  const scaleOptions = currentScale.map((s: any) => s.value)

  const isLocked = nextRefreshAt && now < new Date(nextRefreshAt) && !forceReport && !hasIncompleteProgress

  if (isLocked) {
    const timeLeft = new Date(nextRefreshAt!).getTime() - now.getTime()
    const hours = Math.floor(timeLeft / (1000 * 60 * 60))
    const minutes = Math.floor((timeLeft / (1000 * 60)) % 60)
    const seconds = Math.floor((timeLeft / 1000) % 60)
    const timeStr = [hours.toString().padStart(2, '0'), minutes.toString().padStart(2, '0'), seconds.toString().padStart(2, '0')].join(':')

    return (
      <div className="absolute inset-0 z-50 flex flex-col items-center justify-center p-6 text-center bg-background/95 backdrop-blur-xl overflow-hidden">
        {/* Match the check-in chat's spectral blobs for visual consistency */}
        <div className="pointer-events-none absolute -top-24 -left-24 h-64 w-64 rounded-full bg-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute top-24 -right-20 h-64 w-64 rounded-full bg-accent/20 blur-3xl" />
        
        <div className="relative z-10 space-y-8 flex flex-col items-center">
          <MindScoreAILogo className="w-16 h-16 animate-pulse" />
          <div className="space-y-6 max-w-md">
            <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Clinical Lockdown</h2>
            <div className="flex flex-col items-center gap-4">
              <p className="text-rose-500 font-bold uppercase tracking-[0.2em] animate-pulse px-4 text-sm leading-relaxed">
                the report cannot be generated again before 24 hours , time left : {timeStr}
              </p>
              {/* THICK RED LINE */}
              <div className="h-2 w-full bg-red-600 rounded-full shadow-[0_0_25px_rgba(220,38,38,0.4)]" />
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Protocol requires 24 hours between assessments for data stability. You can pay 50 tokens to skip the wait.
            </p>
          </div>

          <div className="flex flex-col gap-3 w-full max-w-xs">
            <Button 
              onClick={async () => {
                try {
                  await spendTokens(50, 'Cooldown Skip')
                  setForceReport(true)
                  setNextRefreshAt(null)
                } catch (err) {
                  console.error("Failed to pay for cooldown skip:", err)
                  alert("Payment failed. Make sure you have enough tokens.")
                }
              }} 
              className="rounded-2xl h-14 font-black uppercase tracking-widest bg-emerald-600 hover:bg-emerald-700 shadow-xl shadow-emerald-500/20"
            >
              <Zap className="w-5 h-5 mr-3" />
              Pay 50 Tokens to Skip
            </Button>

            <Button onClick={() => router.push('/app')} variant="outline" className="rounded-2xl h-12 font-black uppercase tracking-widest border-2 hover:bg-muted transition-colors">
              <LayoutDashboard className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Button>

            <Button onClick={() => router.push('/app/history')} variant="outline" className="rounded-2xl h-12 font-black uppercase tracking-widest border-2 hover:bg-muted transition-colors opacity-80">
              <FileText className="w-4 h-4 mr-2" />
              Report History
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="absolute inset-x-0 top-0 bottom-24 lg:bottom-0 z-30 flex flex-col bg-background/50 overflow-hidden backdrop-blur-3xl min-h-0">
      <div className="pointer-events-none absolute -top-24 -left-24 h-64 w-64 rounded-full bg-primary/10 blur-3xl" />
      <div className="pointer-events-none absolute top-24 -right-20 h-64 w-64 rounded-full bg-accent/10 blur-3xl" />

      <div className="border-b bg-card/90 backdrop-blur-sm px-4 py-3 flex items-center justify-between relative z-10 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3">
          <Button 
            variant="ghost" 
            size="icon" 
            className="w-8 h-8 rounded-full hover:bg-muted shrink-0" 
            onClick={() => router.back()}
            title="Go Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <MindScoreAILogo className="w-6 h-6 shrink-0" />
          {walletAddress ? (
            <span className="font-medium text-sm truncate">
              {walletAddress.substring(0, 10)}...{walletAddress.substring(walletAddress.length - 8)}
            </span>
          ) : (
            <span className="font-medium text-sm text-muted-foreground whitespace-nowrap">Guest Mode</span>
          )}
        </div>
        <div className="relative group cursor-default">
          <div className="absolute inset-0 bg-primary/20 blur-[10px] scale-[1.3] rounded-full opacity-60 animate-pulse duration-3000" />
          <p className="relative text-[10px] font-black text-foreground drop-shadow-[0_0_8px_rgba(0,0,0,0.05)] group-hover:drop-shadow-[0_0_15px_rgba(0,0,0,0.1)] transition-all duration-700 animate-[pulse_3s_ease-in-out_infinite] whitespace-nowrap">
            Made with love by Team Forged Knights 🫶
          </p>
        </div>
      </div>

      <div className="max-w-5xl w-full mx-auto flex-1 flex flex-col min-h-0">
        {!assessmentComplete && assessmentReady && questions.length > 0 && messages.length > 1 && (
          <div className="px-4 pt-4 relative z-10">
            <div className="rounded-2xl border border-border/70 bg-card/80 backdrop-blur-sm px-4 py-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-muted-foreground">Assessment Progress</p>
                <p className="text-xs font-medium">{currentQuestionIndex + 1}/{questions.length}</p>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div className="h-full bg-primary transition-all duration-300" style={{ width: `${progressPercent}%` }} />
              </div>
            </div>
          </div>
        )}

        {!assessmentComplete && assessmentReady && messages.length === 1 && currentQuestionIndex === 0 && (
          <div className="px-4 pt-4 relative z-10">
            <div className="rounded-2xl border border-border/70 bg-card/80 backdrop-blur-sm px-4 py-3 flex flex-col items-center gap-3">
              <p className="text-sm font-medium text-foreground">Ready for today's check-in?</p>
              <Button type="button" onClick={startNewAssessment} disabled={isTyping} className="w-full h-12 rounded-xl font-bold bg-primary hover:bg-primary/90">
                Start Questionnaire
              </Button>
            </div>
          </div>
        )}

        {assessmentComplete && (
          <div className="px-4 pt-2 relative z-10">
            <div className="rounded-2xl border border-border/70 bg-card/80 backdrop-blur-sm px-4 py-3 flex flex-wrap items-center gap-3 justify-between">
              <div className="text-xs text-muted-foreground">
                This view shows your latest report. Want a fresh 15-question check-in?
              </div>
              <Button type="button" variant="outline" size="sm" onClick={startNewAssessment} disabled={isTyping}>
                Generate New Report
              </Button>
            </div>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-6 space-y-4 relative z-10">
          {messages.map((message) => (
            <div key={message.id} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`rounded-3xl px-5 py-3.5 max-w-[88%] whitespace-pre-wrap shadow-sm ${
                  message.role === 'user'
                    ? 'bg-gradient-to-br from-primary to-primary/85 text-primary-foreground'
                    : 'bg-card/95 border border-border/70'
                }`}
              >
                {message.role === 'assistant' && (
                  <div className="flex items-center gap-2 mb-1">
                    <Sparkles className="w-4 h-4 text-primary" />
                    <span className="text-xs text-primary font-medium">MindScore AI</span>
                  </div>
                )}
                {(() => {
                  if (!message.content.includes('Response Options:')) return message.content;
                  const parts = message.content.split('Response Options:');
                  return (
                    <>
                      {parts[0]}
                      <div className="mt-2 pt-2 border-t border-border/20">
                        <span className="text-[11px] font-semibold opacity-70 uppercase tracking-wider">Response Options</span>
                        <div className="text-[13px] leading-snug mt-1 opacity-80 font-medium">
                          {parts[1].trim()}
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          ))}

          {isTyping && <TypingIndicator />}
          <div ref={messagesEndRef} />
        </div>

        <form ref={formRef} onSubmit={handleSubmit} className="p-4 bg-card/90 backdrop-blur-sm border-t relative z-10">
          {awaitingProof && (
            <div className="mb-3 space-y-2">
              <label className="text-xs text-muted-foreground">Upload proof (PDF/image required)</label>
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-muted-foreground"
                disabled={proofUploading}
              />
              {proofError && <p className="text-xs text-destructive">{proofError}</p>}
            </div>
          )}
          {activeQuestion?.options && !assessmentComplete && messages.length > 1 && (
            <div className="mb-6 px-1">
              <div className="flex flex-wrap gap-2 w-full max-w-4xl mx-auto overflow-y-auto max-h-[250px] p-2 scrollbar-thin">
                {activeQuestion.options.map((opt: string) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setInput(opt)
                      setTimeout(() => {
                        formRef.current?.requestSubmit()
                      }, 50)
                    }}
                    className={`px-4 py-2 text-xs font-bold rounded-xl border-2 transition-all duration-300 ${
                      input === opt
                        ? 'bg-primary text-primary-foreground border-primary shadow-lg'
                        : 'bg-card/40 backdrop-blur-sm border-border/40 hover:border-primary/40 hover:bg-muted/30'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {scaleOptions.length > 0 && !activeQuestion?.options && !assessmentComplete && messages.length > 1 && (
            <div className="mb-6 px-1">
              <div className="flex gap-2 w-full max-w-4xl mx-auto overflow-x-auto pb-2 scrollbar-none">
                {currentScale.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => {
                      setInput(String(s.value))
                      // Short delay to allow state update before submission
                      setTimeout(() => {
                        formRef.current?.requestSubmit()
                      }, 50)
                    }}
                    className={`h-16 min-w-[75px] flex-1 rounded-2xl border-2 flex flex-col items-center justify-center transition-all duration-300 p-2 gap-0.5 group ${
                      input === String(s.value)
                        ? 'bg-primary text-primary-foreground border-primary shadow-lg -translate-y-1'
                        : 'bg-card/40 backdrop-blur-sm border-border/40 hover:border-primary/40 hover:bg-muted/30'
                    }`}
                  >
                    <span className="text-xl font-bold leading-none">{s.value}</span>
                    <span className="text-xs leading-tight font-medium opacity-90 text-center px-1">
                      {s.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  formRef.current?.requestSubmit()
                }
              }}
              placeholder={
                inChatMode
                  ? 'Ask your follow-up question...'
                  : 'Type your answer...'
              }
              className="flex-1 p-3 rounded-xl bg-background border border-border resize-none"
              disabled={isTyping || !assessmentReady || awaitingProof || (messages.length === 1 && !assessmentComplete)}
              rows={2}
            />
            <Button
              type="submit"
              disabled={
                isTyping ||
                !assessmentReady ||
                (!input.trim() && !(awaitingProof && proofFile)) ||
                (messages.length === 1 && !assessmentComplete)
              }
              size="lg"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </form>
      </div>

      <ReportModal 
        isOpen={showReportModal} 
        onClose={() => setShowReportModal(false)} 
        report={currentReport} 
      />
    </div>
  )
}
