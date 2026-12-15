// Port of UnifiedDashboard.kt (Speed Analyzer). Engine: src/audio/engine.ts (UnifiedViewModel), DSP: src/audio/dsp.ts.
import { CSSProperties, ReactNode, useEffect, useState } from 'react'
import { Product, displayName, hasMotor } from '../data/product'
import { MeasurementStore } from '../data/measurements'
import { claimIsRange, claimText, checkClaim, speedClaim, verdictDiffText, NOT_PUBLISHED } from '../data/specs'
import { useProducts } from '../data/repository'
import { useStore } from '../data/store'
import { useAccess } from '../data/access'
import { AnalyzerMode } from '../nav/screens'
import { analyzer, UnifiedState } from '../audio/engine'
import { ScreenHeader, BottomSheet, showToast } from '../ui/Common'
import { ProductPickerList } from '../ui/Pickers'
import { ImpactGauge, UltraGauge } from '../ui/Gauges'
import { DRYER_MOTORS, MotorSelector, SpinningMotor, motorStyleForKey } from '../ui/MotorArt'
import { ReadableWidth } from '../ui/adaptive'
import { t, useLang } from '../ui/i18n'
import { assetUrl } from '../data/repository'

export interface UnifiedDashboardProps {
  initialMode: AnalyzerMode | null | undefined
  product: Product | null | undefined
  onBack: () => void
}

const CYAN = '#00E5FF'
const LIME = '#CCFF00'
const RED = '#FF1744'

const card = (radius: number, alpha: number): CSSProperties => ({
  background: `rgba(0,0,0,${alpha})`, borderRadius: radius, width: '100%',
})

export function UnifiedDashboard({ initialMode, product, onBack }: UnifiedDashboardProps) {
  useLang()
  const state = useStore(analyzer.state)
  const { isRep } = useAccess()
  const allProducts = useProducts()
  const [target, setTarget] = useState<Product | null | undefined>(product)
  const [showPicker, setShowPicker] = useState(false)
  // rememberSaveable(product?.id): the SHAVER segment starts selected when a shaver opened the screen.
  const [shaver, setShaver] = useState(product?.category === 'SHAVER')
  // rememberSaveable: key of the selected dryer motor tile ("other" when no tile has the current blade count).
  const [motorKey, setMotorKey] = useState(() => DRYER_MOTORS.find(m => m.blades === analyzer.state.get().dryerBladeCount)?.key ?? 'other')

  // remember(product?.id)
  useEffect(() => { setTarget(product); setShaver(product?.category === 'SHAVER') }, [product?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (initialMode && initialMode !== analyzer.state.get().mode) analyzer.setMode(initialMode)
  }, [initialMode])

  // Turn the microphone off when leaving this screen or when the tab goes to the background.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') analyzer.stop() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onHide as EventListener)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onHide as EventListener)
      analyzer.stop()
    }
  }, [])

  const save = (p: Product) => {
    const rpm = analyzer.state.get().displayedValue
    if (rpm <= 0) return
    MeasurementStore.add({ productId: p.id, rpm, mode: analyzer.state.get().mode, timestamp: Date.now() })
    setTarget(p)
    showToast(`${t('Saved to')} ${p.name}: ${rpm} RPM`)
  }

  const gaugeStyle: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' }
  const canSave = state.displayedValue > 0
  const choices = allProducts.filter(p => state.mode === 'DRYER' ? p.category === 'DRYER'
    : shaver ? p.category === 'SHAVER'
    : hasMotor(p.category) && p.category !== 'DRYER' && p.category !== 'SHAVER')

  return (
    <div className="screen" style={{ position: 'relative' }}>
      <img src={assetUrl('img/bgapp.webp')} alt="" aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }} />
      <div className="scroll" style={{ position: 'relative' }}>
        <ReadableWidth maxWidth={720}>
          <ScreenHeader title={t('SPEED ANALYZER')} subtitle={t('RPM VIA MICROPHONE')} onBack={onBack} />

          <div className="col" style={{ padding: '0 24px', alignItems: 'center' }}>
            {/* CLIPPER / TRIMMER | SHAVER | DRYER segmented control */}
            <div style={{ display: 'flex', width: '100%', margin: '16px 0' }} role="tablist">
              <Segment selected={state.mode === 'CLIPPER' && !shaver} first onClick={() => { setShaver(false); if (state.mode !== 'CLIPPER') analyzer.setMode('CLIPPER') }}>{t('CLIPPER / TRIMMER')}</Segment>
              <Segment selected={state.mode === 'CLIPPER' && shaver} middle onClick={() => { setShaver(true); if (state.mode !== 'CLIPPER') analyzer.setMode('CLIPPER') }}>{t('SHAVER')}</Segment>
              <Segment selected={state.mode === 'DRYER'} onClick={() => analyzer.setMode('DRYER')}>{t('DRYER')}</Segment>
            </div>

            {/* Gauge with the spinning motor art behind it */}
            <div style={{ position: 'relative', width: '100%', height: 280, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {state.mode === 'DRYER'
                ? <SpinningMotor bladeCount={state.dryerBladeCount} style={motorStyleForKey(motorKey)} displayedValue={state.displayedValue} running={state.isRunning} size={250} />
                : <SpinningMotor bladeCount={3} style="ROTOR" displayedValue={state.displayedValue} running={state.isRunning} size={230} />}
              {state.mode === 'CLIPPER'
                ? <ImpactGauge rpm={state.displayedValue} style={gaugeStyle} />
                : <UltraGauge rpm={state.displayedValue} style={gaugeStyle} />}
            </div>

            {/* Claimed vs measured for the product being tested */}
            {target && <TestingCard target={target} rpm={state.displayedValue} />}

            <div style={{ height: 16 }} />
            {isRep ? (<>
            <button
              className="bounce"
              disabled={!canSave}
              onClick={() => { if (target) save(target); else setShowPicker(true) }}
              style={{
                width: '100%', height: 50, border: 'none', borderRadius: 14, fontWeight: 900, fontSize: 14, letterSpacing: 0.5,
                cursor: canSave ? 'pointer' : 'default',
                background: canSave ? LIME : 'rgba(255,255,255,0.08)', color: canSave ? '#000' : 'gray',
              }}
            >
              {target ? t('SAVE READING') : t('SAVE READING TO A PRODUCT')}
            </button>
            {target && (
              <button onClick={() => setShowPicker(true)} style={{ background: 'none', border: 'none', color: 'gray', fontSize: 12, padding: '10px 12px', cursor: 'pointer' }}>
                {t('Change product')}
              </button>
            )}
            </>) : (
              <div style={{ width: '100%', textAlign: 'center', color: 'gray', fontSize: 13, padding: '14px 0' }}>{t('Sign in to save readings')}</div>
            )}

            <div style={{ height: 16 }} />

            {state.mode === 'DRYER' && (
              <>
                <MotorSelector
                  bladeCount={state.dryerBladeCount} selectedKey={motorKey}
                  onSelect={(key, blades) => { setMotorKey(key); analyzer.setDryerBladeCount(blades) }}
                  lastHz={state.lastHz} running={state.isRunning}
                />
                <div style={{ height: 24 }} />
              </>
            )}

            <ProControls state={state} onToggle={() => analyzer.toggleMeasurement()} />

            <div style={{ height: 32 }} />
            <UnifiedInstructions mode={state.mode} shaver={shaver} />
            <div style={{ height: 48 }} />
          </div>
        </ReadableWidth>
      </div>

      {showPicker && (
        <BottomSheet onClose={() => setShowPicker(false)}>
          <ProductPickerList
            title={t('Which product are you measuring?')}
            subtitle={t("The reading is saved to that product's page.")}
            products={choices}
            onPick={p => {
              setShowPicker(false)
              setTarget(p)
              if (analyzer.state.get().displayedValue > 0) save(p)
            }}
          />
        </BottomSheet>
      )}
    </div>
  )
}

/** Material3 SingleChoiceSegmentedButton look (dark scheme). */
function Segment({ selected, first, middle, onClick, children }: { selected: boolean; first?: boolean; middle?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      role="tab" aria-selected={selected} onClick={onClick}
      style={{
        flex: 1, height: 40, cursor: 'pointer', fontSize: 12, fontWeight: 500, letterSpacing: 0.1,
        border: '1px solid #938F99', borderLeftWidth: first ? 1 : 0,
        borderRadius: first ? '20px 0 0 20px' : middle ? 0 : '0 20px 20px 0',
        background: selected ? '#4A4458' : 'transparent', color: selected ? '#E8DEF8' : '#CAC4D0',
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
      }}
    >
      {selected && <span aria-hidden>✓</span>}{children}
    </button>
  )
}

function TestingCard({ target, rpm }: { target: Product; rpm: number }) {
  const claim = speedClaim(target)
  const verdict = claim && rpm > 0 ? checkClaim(claim, rpm) : null
  const claimLine = (claim && claimIsRange(claim) ? claimText(claim) : null) ?? target.rpmText ?? (claim ? claimText(claim) : null) ?? t(NOT_PUBLISHED)
  return (
    <div style={{ ...card(16, 0.6), marginTop: 8, padding: 14 }}>
      <div style={{ color: '#fff', fontWeight: 700, fontSize: 14 }}>{t('TESTING') + ': ' + displayName(target)}</div>
      <div style={{ color: 'gray', fontSize: 13 }}>{t('Brand claims') + ': ' + claimLine}</div>
      {claim && verdict && (
        <div style={{ color: verdict.matches ? LIME : '#FFAB40', fontSize: 13, fontWeight: 700 }}>
          {t('Now') + `: ${rpm} RPM · ` + t(verdict.label) + (claimIsRange(claim) && verdict.diffPct === 0 ? '' : ` (${verdictDiffText(verdict)})`)}
        </div>
      )}
    </div>
  )
}

function ProControls({ state, onToggle }: { state: UnifiedState; onToggle: () => void }) {
  const lang = useLang()
  const healthColor: Record<string, string> = {
    'CLEAN SIGNAL': '#00FF00', 'GOOD SIGNAL': LIME, 'WEAK SIGNAL': '#FFFF00', 'TOO NOISY': '#FF8A65',
  }
  // Web-only hint: the browser, not the OS, asks for the microphone.
  const hint = state.status === 'MICROPHONE PERMISSION NEEDED'
    ? (lang === 'es' ? 'Permite el micrófono en la configuración del sitio de tu navegador y pulsa START otra vez.' : 'Allow microphone access in your browser\'s site settings, then press START again.')
    : state.status === 'MICROPHONE UNAVAILABLE'
      ? (lang === 'es' ? 'No se encontró micrófono, o la página necesita HTTPS.' : 'No microphone found, or the page needs HTTPS.')
      : null
  return (
    <div style={{ ...card(20, 0.6), padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      {state.mode === 'CLIPPER' && state.isRunning ? (
        <>
          <div style={{ color: healthColor[state.clipperHealth] ?? '#fff', fontWeight: 700, fontSize: 18 }}>{t(state.clipperHealth)}</div>
          <div style={{ color: 'gray', fontSize: 13 }}>{t('Signal strength') + ': ' + t(state.clipperQuality)}</div>
        </>
      ) : (
        <div style={{ color: state.isRunning ? LIME : 'gray', fontWeight: 800, fontSize: 13 }}>{t(state.status)}</div>
      )}
      {hint && <div style={{ color: 'gray', fontSize: 12, textAlign: 'center', marginTop: 6 }}>{hint}</div>}

      {state.isRunning && (
        <>
          <div style={{ height: 12 }} />
          <div style={{ color: 'gray', fontSize: 10, fontWeight: 700 }}>{t('MIC LEVEL')}</div>
          {/* LinearProgressIndicator: orange when quiet, yellow, then green (see report on the 0.25 threshold) */}
          <div style={{ width: '100%', height: 6, marginTop: 4, borderRadius: 3, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
            <div style={{ width: `${state.micLevel * 100}%`, height: '100%', borderRadius: 3, background: state.micLevel < 0.25 ? '#FF8A65' : state.micLevel < 0.5 ? '#FFFF00' : '#69F0AE', transition: 'width 120ms linear' }} />
          </div>
        </>
      )}

      <div style={{ height: 16 }} />
      <button
        className="bounce" onClick={onToggle}
        style={{ width: '100%', height: 56, border: 'none', borderRadius: 14, background: state.isRunning ? RED : CYAN, color: '#000', fontWeight: 700, fontSize: 14, letterSpacing: 0.5, cursor: 'pointer' }}
      >
        {state.isRunning ? 'STOP SENSOR' : 'START ANALYZER'}
      </button>
    </div>
  )
}

function UnifiedInstructions({ mode, shaver }: { mode: 'CLIPPER' | 'DRYER'; shaver: boolean }) {
  const rows = mode === 'CLIPPER' && shaver
    ? ['• Place the mic close to the shaver head (foils), not touching it.', '• Avoid loud background voices or music.', "• The signal label shows how clean the sound is, not the shaver's condition."]
    : mode === 'CLIPPER'
      ? ["• Place the phone's mic near the clipper blade.", '• Avoid loud background voices or music.', "• The signal label shows how clean the sound is, not the clipper's condition."]
      : ['• Place the mic near the REAR intake filter.', "• Pick the dryer's motor (BLDC 29 mm = 13 blades, 32 mm = 15). Not sure? Use FIND BLADE COUNT.", '• Very fast dryers (about 90,000+ RPM) may read low: the sound is too high-pitched for phone mics.']
  return (
    <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: 16, width: '100%', padding: 16 }}>
      <div style={{ color: CYAN, fontSize: 12, fontWeight: 700 }}>{t('PRO TIPS')}</div>
      <div style={{ height: 8 }} />
      {[
        '• Press START with the tool off: the app first learns the room noise, then turn the tool on.',
        ...rows,
        '• On a tablet the mic is usually on the top edge or next to the camera: point that side at the blade and watch the MIC LEVEL bar.',
        '• Keep the phone steady for 2–3 seconds.',
      ].map(r => (
        <div key={r} style={{ color: '#D3D3D3', fontSize: 13, padding: '2px 0' }}>{t(r)}</div>
      ))}
    </div>
  )
}
