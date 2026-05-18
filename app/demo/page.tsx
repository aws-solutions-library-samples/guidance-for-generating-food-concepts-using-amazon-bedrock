'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'
import { AuthGuard } from '@/lib/auth-guard'
import { useAuth } from '@/lib/auth-context'
import { authFetch } from '@/lib/api'

const QUICK_PROMPTS = [
  { category: 'Snack Bars', positioning: 'High-protein, budget-friendly' },
  { category: 'Ready Meals', positioning: 'Premium, plant-based' },
  { category: 'Granola', positioning: 'Healthy, organic' },
  { category: 'Frozen Desserts', positioning: 'Indulgent, artisan' },
]

const OUTPUT_TABS = [
  { key: 'concepts', label: 'Concepts', icon: '💡', color: '#3b82f6' },
  { key: 'recipe', label: 'BOM & Recipe', icon: '🧪', color: '#8b5cf6' },
  { key: 'packaging', label: 'Packaging', icon: '📦', color: '#f59e0b' },
  { key: 'label', label: 'Label & Pricing', icon: '🏷️', color: '#10b981' },
]

const DEFAULT_PERSONAS = [
  { name: 'Health-Conscious Parent', age: 35, description: 'Busy parent seeking nutritious options for the family', icon: '👨‍👩‍👧', preferences: 'Clear nutrition info, natural ingredients', shoppingBehavior: 'Reads labels carefully' },
  { name: 'Active Professional', age: 28, description: 'Young professional prioritizing convenience and health', icon: '💼', preferences: 'Modern design, portable packaging', shoppingBehavior: 'Quick decisions, brand-conscious' },
  { name: 'Eco-Conscious Shopper', age: 42, description: 'Sustainability-focused consumer who researches products', icon: '🌿', preferences: 'Eco-friendly packaging, ethical sourcing', shoppingBehavior: 'Research-driven, compares products' },
]

function DemoPageContent() {
  const { signOut, user } = useAuth()
  // Input state
  const [category, setCategory] = useState('')
  const [positioning, setPositioning] = useState('')
  const [concepts, setConcepts] = useState<any[]>([])
  const [selectedConcept, setSelectedConcept] = useState<any>(null)
  const [personas, setPersonas] = useState<any[]>(DEFAULT_PERSONAS)
  const [selectedPersona, setSelectedPersona] = useState<any>(null)

  // Generation state
  const [phase, setPhase] = useState<'input' | 'generating' | 'results'>('input')
  const [activeTab, setActiveTab] = useState('concepts')
  const [sessionId, setSessionId] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Output state
  const [recipe, setRecipe] = useState<any>(null)
  const [bom, setBom] = useState<any[] | null>(null)
  const [packaging, setPackaging] = useState<any>(null)
  const [label, setLabel] = useState<any>(null)

  // Loading states per tab
  const [loadingStates, setLoadingStates] = useState({
    concepts: false,
    recipe: false,
    packaging: false,
    label: false,
  })

  // Step 1 sub-phase
  const [inputStep, setInputStep] = useState<'category' | 'concept' | 'persona'>('category')
  const [loadingConcepts, setLoadingConcepts] = useState(false)
  const [loadingPersonas, setLoadingPersonas] = useState(false)

  // Hover state for concept cards
  const [hoveredConcept, setHoveredConcept] = useState<number | null>(null)

  // ─── Warm up Lambda on page load ───
  useEffect(() => {
    fetch('/api/health').catch(() => {})
  }, [])

  // ─── #1: Auto-switch to tabs as they complete ───
  const prevRecipe = useRef(recipe)
  const prevPackaging = useRef(packaging)
  const prevLabel = useRef(label)

  useEffect(() => {
    if (!prevRecipe.current && recipe) {
      setActiveTab('recipe')
    }
    prevRecipe.current = recipe
  }, [recipe])

  useEffect(() => {
    if (!prevPackaging.current && packaging) {
      setActiveTab('packaging')
    }
    prevPackaging.current = packaging
  }, [packaging])

  useEffect(() => {
    if (!prevLabel.current && label) {
      setActiveTab('label')
    }
    prevLabel.current = label
  }, [label])

  // Generate concepts from category
  const handleGenerateConcepts = async (retryWithFewer = false) => {
    setLoadingConcepts(true)
    setErrorMessage(null)
    const count = retryWithFewer ? 3 : 4
    try {
      const res = await authFetch('/api/concepts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, positioning, count }),
      })
      if (!res.ok) {
        if ((res.status === 503 || res.status === 504) && !retryWithFewer) {
          // Auto-retry with fewer concepts on cold start timeout
          setLoadingConcepts(false)
          return handleGenerateConcepts(true)
        }
        if (res.status === 503 || res.status === 504) {
          setErrorMessage('The service is warming up. Please wait a few seconds and try again.')
        } else {
          const err = await res.json().catch(() => ({ error: 'Request failed' }))
          setErrorMessage(err.error || 'An error occurred. Please try again.')
        }
        setLoadingConcepts(false)
        return
      }
      const data = await res.json()
      setSessionId(data.sessionId)
      setConcepts(data.concepts || [])
      setInputStep('concept')
    } catch (error) {
      if (!retryWithFewer) {
        return handleGenerateConcepts(true)
      }
      setErrorMessage('The service is warming up. Please wait a few seconds and try again.')
    } finally {
      setLoadingConcepts(false)
    }
  }

  // Select concept (no longer auto-generates personas)
  const handleConceptSelect = (concept: any) => {
    setSelectedConcept(concept)
  }

  // Generate AI personas on demand
  const handleGeneratePersonas = async () => {
    setLoadingPersonas(true)
    try {
      const conceptData = selectedConcept || { name: category, category, description: positioning, nutritionalPositioning: positioning, priceTier: 'mid-tier' }
      const res = await authFetch('/api/personas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ concept: conceptData }),
      })
      const data = await res.json()
      setPersonas(data.personas || DEFAULT_PERSONAS)
      setSelectedPersona(null)
    } catch (error) {
      console.error('Error generating personas:', error)
    } finally {
      setLoadingPersonas(false)
    }
  }

  // Fire all generation in parallel
  const handleGenerateAll = async () => {
    if (!selectedConcept || !selectedPersona) return

    setPhase('generating')
    setActiveTab('concepts')
    setLoadingStates({ concepts: false, recipe: true, packaging: true, label: true })

    // Fully sequential execution — each call must complete within API Gateway 30s timeout
    try {
      const recipeRes = await authFetch('/api/recipe-bom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, concept: selectedConcept, batchSize: 1000 }),
      })
      const recipeData = await recipeRes.json()
      setRecipe(recipeData.recipe)
      setBom(recipeData.bom)
      setLoadingStates(prev => ({ ...prev, recipe: false }))

      const packagingRes = await authFetch('/api/packaging', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, concept: selectedConcept, persona: selectedPersona }),
      })
      const packagingData = await packagingRes.json()
      setPackaging(packagingData.packaging)
      setLoadingStates(prev => ({ ...prev, packaging: false }))

      const labelRes = await authFetch('/api/label', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, recipe: recipeData.recipe, bom: recipeData.bom, concept: selectedConcept }),
      })
      const labelData = await labelRes.json()
      setLabel(labelData.label)
      setLoadingStates(prev => ({ ...prev, label: false }))
    } catch (err) {
      console.error('Generation error:', err)
      setErrorMessage('The service timed out. Please wait a moment and try again.')
      setLoadingStates({ concepts: false, recipe: false, packaging: false, label: false })
    }

    setPhase('results')
  }

  // ─── #10: Regenerate per section ───
  const handleRegenerateSection = useCallback(async (section: string) => {
    if (section === 'recipe') {
      setRecipe(null)
      setBom(null)
      setLoadingStates(prev => ({ ...prev, recipe: true }))
      try {
        const res = await authFetch('/api/recipe-bom', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, concept: selectedConcept, batchSize: 1000 }),
        })
        const data = await res.json()
        setRecipe(data.recipe)
        setBom(data.bom)
      } catch (err) { console.error(err) }
      setLoadingStates(prev => ({ ...prev, recipe: false }))
    }

    if (section === 'packaging') {
      setPackaging(null)
      setLoadingStates(prev => ({ ...prev, packaging: true }))
      try {
        const res = await authFetch('/api/packaging', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, concept: selectedConcept, persona: selectedPersona }),
        })
        const data = await res.json()
        setPackaging(data.packaging)
      } catch (err) { console.error(err) }
      setLoadingStates(prev => ({ ...prev, packaging: false }))
    }

    if (section === 'label') {
      if (!recipe || !bom) return
      setLabel(null)
      setLoadingStates(prev => ({ ...prev, label: true }))
      try {
        const res = await authFetch('/api/label', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, recipe, bom, concept: selectedConcept }),
        })
        const data = await res.json()
        setLabel(data.label)
      } catch (err) { console.error(err) }
      setLoadingStates(prev => ({ ...prev, label: false }))
    }
  }, [sessionId, selectedConcept, selectedPersona, recipe, bom])

  const handleReset = () => {
    setPhase('input')
    setInputStep('category')
    setCategory('')
    setPositioning('')
    setConcepts([])
    setSelectedConcept(null)
    setPersonas(DEFAULT_PERSONAS)
    setSelectedPersona(null)
    setRecipe(null)
    setBom(null)
    setPackaging(null)
    setLabel(null)
    setSessionId('')
  }

  const completedCount = [recipe, packaging, label].filter(Boolean).length
  const totalSteps = 3

  // ─── INPUT PHASE ───
  if (phase === 'input') {
    return (
      <div className="container" style={{ maxWidth: '800px' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <Link href="/"><img src="/awslogo.png" alt="AWS" style={{ height: '32px', width: 'auto', opacity: 0.8, cursor: 'pointer' }} /></Link>
              <h1 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'white' }}>The Food Lab</h1>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', marginTop: '0.375rem', marginLeft: '0.125rem' }}>
              <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Powered by Amazon Bedrock</span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <Link href="/architecture" style={{ color: '#64748b', fontSize: '0.875rem', textDecoration: 'none' }}>Architecture →</Link>
            <button onClick={signOut} className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.4rem 0.75rem' }}>Sign Out</button>
          </div>
        </header>

        {/* Progress dots */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginBottom: '2rem' }}>
          {['category', 'concept'].map((step, idx) => (
            <div key={step} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <div style={{
                width: '10px', height: '10px', borderRadius: '50%',
                background: inputStep === step ? '#3b82f6' :
                  (['category', 'concept'].indexOf(inputStep) > idx ? '#10b981' : 'rgba(148,163,184,0.3)'),
                transition: 'all 0.3s ease'
              }} />
              {idx < 1 && <div style={{ width: '40px', height: '2px', background:
                (['category', 'concept'].indexOf(inputStep) > idx ? '#10b981' : 'rgba(148,163,184,0.15)'),
                transition: 'all 0.3s ease'
              }} />}
            </div>
          ))}
        </div>

        {/* Category Input + Persona Selection */}
        {inputStep === 'category' && (
          <div className="card" style={{ animation: 'fadeInUp 0.4s ease-out' }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'white', marginBottom: '0.5rem' }}>
              What would you like to ideate?
            </h2>
            <p style={{ color: '#64748b', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
              Choose a food category, positioning, and target persona.
            </p>
            <label style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 500, fontSize: '0.875rem', color: '#94a3b8' }}>Food Category</label>
            <input type="text" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g., Snack Bars, Ready Meals, Granola" />
            <label style={{ display: 'block', marginBottom: '0.375rem', fontWeight: 500, fontSize: '0.875rem', color: '#94a3b8' }}>Positioning</label>
            <textarea value={positioning} onChange={(e) => setPositioning(e.target.value)} placeholder="e.g., High-protein, budget-friendly, premium" rows={2} />
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
              {QUICK_PROMPTS.map((p, idx) => (
                <button key={idx} className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.375rem 0.75rem' }}
                  onClick={() => { setCategory(p.category); setPositioning(p.positioning) }}>
                  {p.category}
                </button>
              ))}
            </div>

            {/* Persona selection */}
            <div style={{ borderTop: '1px solid rgba(148,163,184,0.1)', paddingTop: '1.25rem', marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'white' }}>Who would you like to ideate for?</h2>
                <button className="btn btn-secondary" style={{ fontSize: '0.7rem', padding: '0.25rem 0.5rem' }}
                  onClick={handleGeneratePersonas} disabled={loadingPersonas}>
                  ✨ Generate with AI
                </button>
              </div>
              {loadingPersonas ? (
                <LoadingBar message="Generating target personas..." />
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                  {personas.map((persona, idx) => (
                    <div key={idx} onClick={() => setSelectedPersona(persona)} style={{
                      padding: '1rem', borderRadius: '12px', cursor: 'pointer', textAlign: 'center',
                      background: selectedPersona?.name === persona.name ? 'rgba(59, 130, 246, 0.15)' : 'rgba(15, 23, 42, 0.5)',
                      border: selectedPersona?.name === persona.name ? '1px solid rgba(59, 130, 246, 0.4)' : '1px solid rgba(148, 163, 184, 0.1)',
                      transition: 'all 0.2s ease',
                    }}>
                      <div style={{ fontSize: '1.5rem', marginBottom: '0.375rem' }}>{persona.icon}</div>
                      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'white', marginBottom: '0.125rem' }}>{persona.name}</div>
                      <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Age: {persona.age}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {loadingConcepts ? (
              <LoadingBar message="Generating product concepts..." />
            ) : (
              <button className="btn btn-primary" onClick={() => handleGenerateConcepts()} disabled={!category.trim() || !selectedPersona}>
                Generate Concepts →
              </button>
            )}

            {errorMessage && (
              <div style={{ marginTop: '1rem', padding: '1rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '8px', color: '#fca5a5' }}>
                ⚠️ {errorMessage}
              </div>
            )}
          </div>
        )}

        {/* ─── Concept + Persona Selection (combined) ─── */}
        {inputStep === 'concept' && (
          <div style={{ animation: 'fadeInUp 0.4s ease-out' }}>
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'white', marginBottom: '0.25rem' }}>Pick a concept</h2>
                  <p style={{ color: '#64748b', fontSize: '0.875rem' }}>{concepts.length} concepts generated for "{category}"</p>
                </div>
                <button className="btn btn-secondary" style={{ fontSize: '0.75rem' }} onClick={() => setInputStep('category')}>← Back</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '0.75rem' }}>
                {concepts.map((concept, idx) => {
                  const isHovered = hoveredConcept === idx
                  const isSelected = selectedConcept?.name === concept.name
                  return (
                    <div key={idx}
                      onClick={() => handleConceptSelect(concept)}
                      onMouseEnter={() => setHoveredConcept(idx)}
                      onMouseLeave={() => setHoveredConcept(null)}
                      style={{
                        padding: '1rem',
                        borderRadius: '12px',
                        cursor: 'pointer',
                        background: isSelected ? 'rgba(59, 130, 246, 0.15)' : isHovered ? 'rgba(59, 130, 246, 0.08)' : 'rgba(15, 23, 42, 0.5)',
                        border: isSelected ? '1px solid rgba(59, 130, 246, 0.4)' : isHovered ? '1px solid rgba(59, 130, 246, 0.25)' : '1px solid rgba(148, 163, 184, 0.1)',
                        transition: 'all 0.25s ease',
                        transform: isHovered ? 'translateY(-2px)' : 'none',
                        boxShadow: isHovered ? '0 8px 24px rgba(0,0,0,0.3)' : 'none',
                        animation: `fadeInUp 0.3s ease-out ${idx * 0.05}s both`
                      }}>
                      <h3 style={{ fontSize: '0.9rem', fontWeight: 600, color: '#3b82f6', marginBottom: '0.375rem' }}>{concept.name}</h3>
                      <p style={{ fontSize: '0.8rem', color: '#94a3b8', lineHeight: 1.5, marginBottom: '0.5rem' }}>{concept.description}</p>
                      <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                        {concept.priceTier} · {concept.flavorProfile?.substring(0, 40)}
                      </div>
                      {/* Expanded details on hover */}
                      <div style={{
                        maxHeight: isHovered ? '200px' : '0',
                        overflow: 'hidden',
                        transition: 'max-height 0.3s ease, opacity 0.3s ease, margin 0.3s ease',
                        opacity: isHovered ? 1 : 0,
                        marginTop: isHovered ? '0.75rem' : '0',
                      }}>
                        <div style={{ borderTop: '1px solid rgba(148,163,184,0.15)', paddingTop: '0.75rem' }}>
                          {concept.targetConsumer && (
                            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.375rem' }}>
                              <span style={{ color: '#64748b' }}>Target: </span>{concept.targetConsumer}
                            </div>
                          )}
                          {concept.nutritionalPositioning && (
                            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.375rem' }}>
                              <span style={{ color: '#64748b' }}>Nutrition: </span>{concept.nutritionalPositioning}
                            </div>
                          )}
                          {concept.flavorProfile && (
                            <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                              <span style={{ color: '#64748b' }}>Flavor: </span>{concept.flavorProfile}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Generate Everything button - appears after concept is selected */}
            {selectedConcept && (
              <div style={{ marginTop: '1rem' }}>
                <button className="btn btn-primary" onClick={handleGenerateAll}
                  style={{ width: '100%', padding: '1rem', fontSize: '1rem' }}>
                  ✨ Generate Everything
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  // ─── GENERATING / RESULTS PHASE ───
  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      {/* Left sidebar */}
      <div style={{
        width: '340px', minWidth: '340px',
        background: 'rgba(15, 23, 42, 0.95)',
        borderRight: '1px solid rgba(148, 163, 184, 0.1)',
        display: 'flex', flexDirection: 'column',
        padding: '1.25rem', overflow: 'auto'
      }}>
        <div style={{ marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.375rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <Link href="/"><img src="/awslogo.png" alt="AWS" style={{ height: '28px', width: 'auto', opacity: 0.9, cursor: 'pointer' }} /></Link>
              <span style={{ fontSize: '1.15rem', fontWeight: 700, color: 'white' }}>The Food Lab</span>
            </div>
            <button onClick={signOut} className="btn btn-secondary" style={{ fontSize: '0.7rem', padding: '0.3rem 0.6rem' }}>Sign Out</button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', marginLeft: '0.125rem' }}>
            <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Powered by Amazon Bedrock</span>
          </div>
        </div>

        <div style={{
          padding: '1.25rem', background: 'rgba(59, 130, 246, 0.1)',
          borderRadius: '10px', border: '1px solid rgba(59, 130, 246, 0.2)', marginBottom: '1.5rem'
        }}>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.375rem' }}>Product</div>
          <div style={{ fontSize: '1rem', fontWeight: 600, color: 'white', marginBottom: '0.25rem' }}>{selectedConcept?.name}</div>
          <div style={{ fontSize: '0.85rem', color: '#cbd5e1' }}>{category}</div>
          <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '1.25rem' }}>{selectedPersona?.icon}</span>
            <span style={{ fontSize: '0.85rem', color: '#cbd5e1' }}>{selectedPersona?.name}</span>
          </div>
        </div>

        <div style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.75rem' }}>Outputs</div>
        {OUTPUT_TABS.map((tab) => {
          const isLoading = loadingStates[tab.key as keyof typeof loadingStates]
          const isComplete = tab.key === 'concepts' ? true :
            tab.key === 'recipe' ? !!recipe :
            tab.key === 'packaging' ? !!packaging : !!label
          const isActive = activeTab === tab.key

          return (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)} style={{
              display: 'flex', alignItems: 'center', gap: '0.75rem',
              width: '100%', padding: '0.875rem',
              background: isActive ? 'rgba(148, 163, 184, 0.12)' : 'transparent',
              border: 'none', borderRadius: '10px',
              cursor: 'pointer', textAlign: 'left',
              marginBottom: '0.375rem', transition: 'all 0.15s ease'
            }}>
              <span style={{ fontSize: '1.25rem' }}>{tab.icon}</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '0.95rem', fontWeight: isActive ? 600 : 500, color: isActive ? 'white' : '#cbd5e1' }}>{tab.label}</div>
                {isLoading && <div style={{ fontSize: '0.8rem', color: tab.color, marginTop: '0.125rem' }}>Generating...</div>}
              </div>
              <div style={{
                width: '10px', height: '10px', borderRadius: '50%',
                background: isLoading ? tab.color : isComplete ? '#10b981' : 'rgba(148,163,184,0.2)',
                animation: isLoading ? 'pulse 1.5s ease-in-out infinite' : 'none',
                boxShadow: isLoading ? `0 0 8px ${tab.color}` : 'none'
              }} />
            </button>
          )
        })}

        <div style={{ marginTop: 'auto', paddingTop: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: '#94a3b8', marginBottom: '0.375rem' }}>
            <span>Progress</span><span>{completedCount}/{totalSteps}</span>
          </div>
          <div style={{ height: '6px', background: 'rgba(148,163,184,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
            <div style={{
              height: '100%', width: `${(completedCount / totalSteps) * 100}%`,
              background: 'linear-gradient(90deg, #3b82f6, #10b981)',
              borderRadius: '3px', transition: 'width 0.5s ease'
            }} />
          </div>
          <button className="btn btn-secondary" onClick={handleReset}
            style={{ width: '100%', marginTop: '1rem', fontSize: '0.875rem', padding: '0.625rem' }}>
            Start Over
          </button>
        </div>
      </div>

      {/* Right content panel */}
      <div style={{ flex: 1, overflow: 'auto', padding: '1.5rem' }}>
        {/* Architecture link */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
          <Link href="/architecture" style={{ color: '#64748b', fontSize: '0.875rem', textDecoration: 'none', transition: 'color 0.2s' }}
            onMouseEnter={(e) => e.currentTarget.style.color = '#94a3b8'}
            onMouseLeave={(e) => e.currentTarget.style.color = '#64748b'}>
            View Architecture →
          </Link>
        </div>
        {activeTab === 'concepts' && <ConceptsPanel concept={selectedConcept} />}
        {activeTab === 'recipe' && <RecipePanel recipe={recipe} bom={bom || []} loading={loadingStates.recipe} onRegenerate={() => handleRegenerateSection('recipe')} />}
        {activeTab === 'packaging' && <PackagingPanel packaging={packaging} setPackaging={setPackaging} loading={loadingStates.packaging} onRegenerate={() => handleRegenerateSection('packaging')} concept={selectedConcept} persona={selectedPersona} />}
        {activeTab === 'label' && <LabelPanel label={label} loading={loadingStates.label} onRegenerate={() => handleRegenerateSection('label')} />}
      </div>
    </div>
  )
}

// ─── Wrap with auth guard ───
export default function DemoPage() {
  return (
    <AuthGuard>
      <DemoPageContent />
    </AuthGuard>
  )
}

// ─── #4: Animated Price Counter ───
function AnimatedPrice({ value, color = '#10b981' }: { value: string, color?: string }) {
  const [display, setDisplay] = useState(value)
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    // Extract numeric value from price string like "£3.99 - £4.99" or "£3.99"
    const match = value.match(/£([\d.]+)/)
    if (!match) { setDisplay(value); return }

    const target = parseFloat(match[1])
    const duration = 1200
    const startTime = Date.now()

    const animate = () => {
      const elapsed = Date.now() - startTime
      const progress = Math.min(elapsed / duration, 1)
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3)
      const current = (target * eased).toFixed(2)
      setDisplay(value.replace(match[1], current))
      if (progress < 1) requestAnimationFrame(animate)
      else setDisplay(value)
    }
    requestAnimationFrame(animate)
  }, [value])

  return <span ref={ref} style={{ color, fontWeight: 700 }}>{display}</span>
}

// ─── #10: Section Header with Regenerate ───
function SectionHeader({ title, onRegenerate, loading }: { title: string, onRegenerate?: () => void, loading?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
      <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'white' }}>{title}</h2>
      {onRegenerate && !loading && (
        <button onClick={onRegenerate} style={{
          background: 'rgba(148,163,184,0.1)', border: '1px solid rgba(148,163,184,0.15)',
          borderRadius: '8px', padding: '0.375rem 0.75rem',
          cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.375rem',
          fontSize: '0.8rem', color: '#94a3b8', transition: 'all 0.2s ease'
        }}
        onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(148,163,184,0.2)'; e.currentTarget.style.color = '#e2e8f0' }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(148,163,184,0.1)'; e.currentTarget.style.color = '#94a3b8' }}
        >
          ↻ Regenerate
        </button>
      )}
    </div>
  )
}

// ─── Loading Bar ───
function LoadingBar({ message }: { message: string }) {
  return (
    <div style={{ padding: '1.25rem', background: 'rgba(59, 130, 246, 0.08)', borderRadius: '10px', border: '1px solid rgba(59, 130, 246, 0.15)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <img src="/aws-icons/bedrock.svg" alt="Bedrock" style={{ width: '20px', height: '20px' }} />
        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#3b82f6' }}>Powered by Amazon Bedrock</span>
      </div>
      <div style={{ fontSize: '0.875rem', color: '#94a3b8', marginBottom: '0.75rem' }}>{message}</div>
      <div style={{ height: '4px', background: 'rgba(59,130,246,0.1)', borderRadius: '2px', overflow: 'hidden', position: 'relative' }}>
        <div style={{
          position: 'absolute', top: 0, left: 0, height: '100%', width: '40%',
          background: 'linear-gradient(90deg, #3b82f6, #06b6d4)',
          borderRadius: '2px', animation: 'slideProgress 2s ease-in-out infinite'
        }} />
      </div>
    </div>
  )
}

// ─── Loading Panel ───
function LoadingPanel({ message }: { message: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '400px' }}>
      <div style={{ position: 'relative', width: '80px', height: '80px', marginBottom: '1.5rem' }}>
        <div style={{
          position: 'absolute', width: '100%', height: '100%',
          border: '3px solid rgba(59,130,246,0.15)', borderTop: '3px solid #3b82f6',
          borderRadius: '50%', animation: 'spin 1.2s linear infinite'
        }} />
        <div style={{
          position: 'absolute', width: '65%', height: '65%', top: '17.5%', left: '17.5%',
          border: '3px solid rgba(6,182,212,0.15)', borderTop: '3px solid #06b6d4',
          borderRadius: '50%', animation: 'spin 1.8s linear infinite reverse'
        }} />
      </div>
      <div style={{ fontSize: '1rem', fontWeight: 500, color: '#e2e8f0', marginBottom: '0.5rem' }}>{message}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.5rem' }}>
        <img src="/aws-icons/bedrock.svg" alt="Bedrock" style={{ width: '18px', height: '18px' }} />
        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Powered by Amazon Bedrock</span>
      </div>
    </div>
  )
}

// ─── Concepts Panel ───
function ConceptsPanel({ concept }: { concept: any }) {
  if (!concept) return null
  return (
    <div style={{ animation: 'fadeIn 0.3s ease-out' }}>
      <SectionHeader title="Selected Concept" />
      <div className="card">
        <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#3b82f6', marginBottom: '0.75rem' }}>{concept.name}</h3>
        <p style={{ color: '#94a3b8', lineHeight: 1.6, marginBottom: '1.25rem', fontSize: '0.9rem' }}>{concept.description}</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          {[
            { label: 'Target Consumer', value: concept.targetConsumer },
            { label: 'Flavor Profile', value: concept.flavorProfile },
            { label: 'Nutritional Positioning', value: concept.nutritionalPositioning },
            { label: 'Price Tier', value: concept.priceTier },
          ].map((item, idx) => (
            <div key={idx} style={{ padding: '0.75rem', background: 'rgba(15,23,42,0.5)', borderRadius: '8px' }}>
              <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.25rem' }}>{item.label}</div>
              <div style={{ fontSize: '0.85rem', color: '#e2e8f0' }}>{item.value}</div>
            </div>
          ))}
        </div>
        {concept.rationale && (
          <div style={{ marginTop: '1rem', padding: '0.75rem', background: 'rgba(59,130,246,0.08)', borderRadius: '8px', border: '1px solid rgba(59,130,246,0.15)' }}>
            <div style={{ fontSize: '0.7rem', color: '#3b82f6', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.25rem' }}>Rationale</div>
            <div style={{ fontSize: '0.85rem', color: '#94a3b8', lineHeight: 1.5 }}>{concept.rationale}</div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Recipe Panel with #10 Regenerate ───
function RecipePanel({ recipe, bom, loading, onRegenerate }: { recipe: any, bom: any[], loading: boolean, onRegenerate: () => void }) {
  const [view, setView] = useState<'recipe' | 'bom'>('bom')

  if (loading) return <LoadingPanel message="Creating recipe and bill of materials..." />
  if (!recipe) return <div style={{ color: '#64748b', textAlign: 'center', padding: '3rem' }}>Waiting for generation...</div>

  return (
    <div style={{ animation: 'fadeIn 0.3s ease-out' }}>
      <SectionHeader title="BOM & Recipe" onRegenerate={onRegenerate} />
      <div style={{ display: 'flex', gap: '0.375rem', marginBottom: '1rem' }}>
        <button className={view === 'bom' ? 'btn btn-primary' : 'btn btn-secondary'}
          style={{ fontSize: '0.8rem', padding: '0.375rem 0.75rem' }} onClick={() => setView('bom')}>BOM</button>
        <button className={view === 'recipe' ? 'btn btn-primary' : 'btn btn-secondary'}
          style={{ fontSize: '0.8rem', padding: '0.375rem 0.75rem' }} onClick={() => setView('recipe')}>Recipe</button>
      </div>
      {view === 'recipe' && (
        <div className="card">
          <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7, fontSize: '0.9rem', color: '#e2e8f0' }}>{recipe.text}</div>
          {recipe.allergens && (
            <div style={{ marginTop: '1rem', padding: '0.75rem', background: 'rgba(245,158,11,0.1)', borderRadius: '8px', border: '1px solid rgba(245,158,11,0.2)' }}>
              <span style={{ fontWeight: 600, color: '#f59e0b', fontSize: '0.85rem' }}>Allergens: </span>
              <span style={{ color: '#fbbf24', fontSize: '0.85rem' }}>{recipe.allergens}</span>
            </div>
          )}
        </div>
      )}
      {view === 'bom' && bom && (
        <div className="card" style={{ overflow: 'auto' }}>
          <table>
            <thead><tr><th>Ingredient</th><th>Qty/Batch</th><th>Unit</th><th>% Weight</th><th>Cost/Unit</th><th>Total</th></tr></thead>
            <tbody>
              {bom.map((item, idx) => (
                <tr key={idx}>
                  <td style={{ color: '#e2e8f0' }}>{item.name}</td>
                  <td>{item.quantityPerBatch?.toFixed(2)}</td>
                  <td>{item.unit}</td>
                  <td>{item.percentWeight?.toFixed(1)}%</td>
                  <td>£{item.costPerUnit?.toFixed(2)}</td>
                  <td>£{item.totalCost?.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ─── Packaging Panel with #10 Regenerate and Refinement ───
function PackagingPanel({ packaging, setPackaging, loading, onRegenerate, concept, persona }: { 
  packaging: any, setPackaging: (p: any) => void, loading: boolean, onRegenerate: () => void, concept: any, persona: any 
}) {
  const [selectedImage, setSelectedImage] = useState<any>(null)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [refinementText, setRefinementText] = useState('')
  const [refining, setRefining] = useState(false)

  const handleSelectImage = (img: any, idx: number) => {
    setSelectedImage(img)
    setSelectedIdx(idx)
    setRefinementText('')
  }

  const handleRefine = async () => {
    if (!refinementText.trim() || selectedIdx === null || !packaging?.images) return
    setRefining(true)
    try {
      const res = await authFetch('/api/packaging-refine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ concept, persona, refinementPrompt: refinementText }),
      })
      const data = await res.json()
      if (data.images && data.images.length >= 2) {
        // Replace the non-selected images with refined ones, keep the selected
        const newImages = packaging.images.map((img: any, idx: number) => {
          if (idx === selectedIdx) return img // keep selected
          return null
        })
        let refIdx = 0
        const updatedImages = newImages.map((img: any) => {
          if (img !== null) return img
          return data.images[refIdx++] || img
        })
        setPackaging({ ...packaging, images: updatedImages })
      }
    } catch (err) {
      console.error('Refinement error:', err)
    } finally {
      setRefining(false)
      setRefinementText('')
    }
  }

  if (loading) return <LoadingPanel message="Generating packaging mockups with Stable Diffusion 3.5..." />
  if (!packaging) return <div style={{ color: '#64748b', textAlign: 'center', padding: '3rem' }}>Waiting for generation...</div>

  return (
    <div style={{ animation: 'fadeIn 0.3s ease-out' }}>
      <SectionHeader title="Packaging Concepts" onRegenerate={onRegenerate} />
      {packaging?.persona && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: '0.75rem',
          padding: '0.75rem 1rem', background: 'rgba(245,158,11,0.08)',
          borderRadius: '10px', border: '1px solid rgba(245,158,11,0.15)',
          marginBottom: '1rem', fontSize: '0.85rem'
        }}>
          <span style={{ fontSize: '1.25rem' }}>{packaging.persona.icon}</span>
          <span style={{ color: '#fbbf24' }}>Designed for {packaging.persona.name}, {packaging.persona.age}</span>
        </div>
      )}
      <div className="image-grid">
        {packaging?.images?.map((img: any, idx: number) => (
          <div key={idx} className="image-card" onClick={() => handleSelectImage(img, idx)}
            style={{ border: selectedIdx === idx ? '2px solid #3b82f6' : '2px solid transparent', transition: 'border 0.2s' }}>
            <img src={img.url} alt={`Packaging ${idx + 1}`} />
            <div style={{ padding: '0.75rem', fontSize: '0.75rem', color: selectedIdx === idx ? '#3b82f6' : '#64748b' }}>
              {selectedIdx === idx ? '✓ Selected' : 'Click to select'}
            </div>
          </div>
        ))}
      </div>
      {selectedImage && (
        <div className="card" style={{ marginTop: '1rem' }}>
          <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'flex-start' }}>
            <img src={selectedImage.url} alt="Selected" style={{ width: '50%', maxHeight: '450px', objectFit: 'contain', borderRadius: '8px', flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ marginBottom: '1rem' }}>
                <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.25rem' }}>Marketing Copy</div>
                <p style={{ fontSize: '0.875rem', lineHeight: 1.6, color: '#e2e8f0' }}>{selectedImage.marketingCopy}</p>
              </div>
              {selectedImage.designRationale && (
                <div style={{ padding: '0.75rem', background: 'rgba(15,23,42,0.5)', borderRadius: '8px', marginBottom: '1rem' }}>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.25rem' }}>Design Rationale</div>
                  <p style={{ fontSize: '0.85rem', lineHeight: 1.5, color: '#94a3b8' }}>{selectedImage.designRationale}</p>
                </div>
              )}

              {/* Refinement input */}
              <div style={{ borderTop: '1px solid rgba(148,163,184,0.1)', paddingTop: '1rem' }}>
                <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>Refine this concept</div>
                <textarea
                  value={refinementText}
                  onChange={(e) => setRefinementText(e.target.value)}
                  placeholder="e.g., Change the background to dark green, Make the text larger, Add a window showing the product..."
                  rows={2}
                  style={{ marginBottom: '0.5rem' }}
                />
                {refining ? (
                  <LoadingBar message="Generating refined packaging..." />
                ) : (
                  <button className="btn btn-primary" onClick={handleRefine} disabled={!refinementText.trim()}
                    style={{ fontSize: '0.85rem', padding: '0.5rem 1rem' }}>
                    ✨ Refine & Generate
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Label Panel with #4 Animated Prices and #10 Regenerate ───
function LabelPanel({ label, loading, onRegenerate }: { label: any, loading: boolean, onRegenerate: () => void }) {
  if (loading) return <LoadingPanel message="Generating label and pricing recommendations..." />
  if (!label) return <div style={{ color: '#64748b', textAlign: 'center', padding: '3rem' }}>Waiting for recipe to complete first...</div>

  return (
    <div style={{ animation: 'fadeIn 0.3s ease-out' }}>
      <SectionHeader title="Label & Recommended Pricing" onRegenerate={onRegenerate} />

      <div style={{
        padding: '0.75rem', background: 'rgba(245,158,11,0.08)',
        borderRadius: '8px', border: '1px solid rgba(245,158,11,0.15)',
        marginBottom: '1rem', fontSize: '0.8rem', color: '#fbbf24'
      }}>
        ⚠️ DRAFT ONLY — Not legally reviewed. For internal review purposes only.
      </div>

      <div className="card">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
          <div>
            <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>Ingredients</div>
            <p style={{ fontSize: '0.85rem', lineHeight: 1.6, color: '#e2e8f0' }}>{label.ingredients}</p>
          </div>
          <div>
            <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>Nutrition Facts</div>
            <table style={{ fontSize: '0.85rem' }}>
              <tbody>
                {label.nutrition && Object.entries(label.nutrition).map(([key, value]) => (
                  <tr key={key}>
                    <td style={{ fontWeight: 500, color: '#e2e8f0', padding: '0.375rem 0.75rem 0.375rem 0' }}>{key}</td>
                    <td style={{ color: '#94a3b8', padding: '0.375rem 0' }}>{value as string}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        {label.allergens && (
          <div style={{ marginTop: '1rem', padding: '0.75rem', background: 'rgba(239,68,68,0.08)', borderRadius: '8px', border: '1px solid rgba(239,68,68,0.15)' }}>
            <span style={{ fontWeight: 600, color: '#ef4444', fontSize: '0.85rem' }}>Allergens: </span>
            <span style={{ color: '#fca5a5', fontSize: '0.85rem' }}>{label.allergens}</span>
          </div>
        )}
      </div>

      {label.pricing && (
        <div className="card" style={{ borderLeft: '3px solid #10b981' }}>
          <div style={{ fontSize: '0.7rem', color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '1rem' }}>
            💰 Pricing Recommendation
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1rem' }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.25rem' }}>Recommended Retail Price</div>
              <div style={{ fontSize: '1.5rem' }}>
                <AnimatedPrice value={label.pricing.recommendedRetailPrice || ''} />
              </div>
              {label.pricing.pricePerUnit && (
                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.125rem' }}>{label.pricing.pricePerUnit}</div>
              )}
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.375rem' }}>Competitor Range</div>
              <div style={{ fontSize: '0.85rem', lineHeight: 2, color: '#e2e8f0' }}>
                <div>Low: <AnimatedPrice value={label.pricing.competitorPricing?.low || ''} color="#94a3b8" /></div>
                <div>Avg: <AnimatedPrice value={label.pricing.competitorPricing?.average || ''} color="#94a3b8" /></div>
                <div>High: <AnimatedPrice value={label.pricing.competitorPricing?.high || ''} color="#94a3b8" /></div>
              </div>
            </div>
          </div>
          {label.pricing.pricingStrategy && (
            <div style={{ padding: '0.75rem', background: 'rgba(15,23,42,0.5)', borderRadius: '8px', marginBottom: '0.75rem' }}>
              <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.25rem' }}>Strategy</div>
              <p style={{ fontSize: '0.85rem', lineHeight: 1.5, color: '#94a3b8' }}>{label.pricing.pricingStrategy}</p>
            </div>
          )}
          {label.pricing.valueProposition && (
            <div style={{ padding: '0.75rem', background: 'rgba(15,23,42,0.5)', borderRadius: '8px' }}>
              <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.25rem' }}>Value Proposition</div>
              <p style={{ fontSize: '0.85rem', lineHeight: 1.5, color: '#94a3b8' }}>{label.pricing.valueProposition}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
