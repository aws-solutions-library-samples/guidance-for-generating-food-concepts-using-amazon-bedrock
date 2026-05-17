'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AuthGuard } from '@/lib/auth-guard'
import './architecture.css'

const NODES = [
  {
    id: 'user', name: 'User Browser', icon: null, emoji: '👤',
    category: 'Client', description: 'React-based UI served via CloudFront.',
    specs: {}
  },
  {
    id: 'cloudfront', name: 'Amazon CloudFront', icon: '/aws-icons/cloudfront.svg',
    category: 'CDN', description: 'Global CDN caching static assets at edge and forwarding API requests to API Gateway HTTP API.',
    specs: { 'Cache': 'Static assets at edge', 'SSL': 'ACM managed', 'Origin': 'API Gateway HTTP API' }
  },
  {
    id: 'apigateway', name: 'API Gateway', sublabel: '(HTTP API)', icon: '/aws-icons/api-gateway.svg',
    category: 'Networking', description: 'HTTP API fronting the Lambda function. Provides a managed HTTPS endpoint with a 30-second integration timeout, replacing the previous Lambda Function URL.',
    specs: { 'Type': 'HTTP API', 'Timeout': '30s', 'Auth': 'None (CloudFront origin)' }
  },
  {
    id: 'lambda', name: 'AWS Lambda', icon: '/aws-icons/lambda.svg',
    category: 'Compute', description: 'Runs the full Next.js application (UI + API routes) as a single container via Lambda Web Adapter. Handles concept generation, recipe/BOM creation, packaging design, label drafting, and export bundling.',
    specs: { 'Runtime': 'Node.js 20 (Docker)', 'Memory': '1024 MB', 'Timeout': '300s', 'Adapter': 'Lambda Web Adapter' }
  },
  {
    id: 'bedrock-claude', name: 'Amazon Bedrock', sublabel: '(Claude Sonnet 4.5)', icon: '/aws-icons/bedrock.svg',
    category: 'AI/ML', description: 'Generates product concepts, recipes, BOMs, labels, pricing analysis, and marketing copy using Claude Sonnet 4.5 via cross-region inference.',
    specs: { 'Model': 'claude-sonnet-4-5', 'Max Tokens': '4096', 'Inference': 'Cross-region', 'Latency': '3-6s' }
  },
  {
    id: 'bedrock-sd', name: 'Amazon Bedrock', sublabel: '(SD 3.5 Large)', icon: '/aws-icons/bedrock.svg',
    category: 'AI/ML', description: 'Creates professional product packaging mockups at 1 megapixel resolution using Stable Diffusion 3.5 Large via Amazon Bedrock in us-west-2.',
    specs: { 'Model': 'sd3-5-large-v1', 'Resolution': '1MP (1:1)', 'Region': 'us-west-2', 'Latency': '10-15s' }
  },
  {
    id: 's3-artifacts', name: 'Amazon S3', sublabel: '(Artifacts)', icon: '/aws-icons/s3.svg',
    category: 'Storage', description: 'Stores generated artifacts including images, BOMs, recipes, labels, and export bundles with lifecycle policies.',
    specs: { 'Retention': '30 days', 'Encryption': 'AES-256' }
  },
  {
    id: 'cognito', name: 'Amazon Cognito', icon: '/aws-icons/cognito.svg',
    category: 'Auth', description: 'Handles user sign-up, sign-in, and JWT-based authentication. Email verification and password policies enforced out of the box.',
    specs: { 'Auth': 'Email + Password', 'Tokens': 'JWT (ID + Access)', 'Free Tier': '10,000 MAUs' }
  },
  {
    id: 'cloudwatch', name: 'Amazon CloudWatch', icon: '/aws-icons/cloudwatch.svg',
    category: 'Monitoring', description: 'Tracks Lambda executions, errors, and performance metrics with log retention and alarms.',
    specs: { 'Logs': 'Lambda', 'Retention': '1 week' }
  },
]

export default function ArchitecturePage() {
  return (
    <AuthGuard>
      <ArchitecturePageContent />
    </AuthGuard>
  )
}

function ArchitecturePageContent() {
  const [selected, setSelected] = useState<string | null>(null)
  const selectedNode = NODES.find(n => n.id === selected)

  // Unit Economics interactive state
  const [runsPerMonth, setRunsPerMonth] = useState(500)
  const costPerRun = 0.14
  const monthlyCost = runsPerMonth * costPerRun
  const annualCost = monthlyCost * 12
  // Traditional approach comparison: agency/consultant cost per product concept
  const traditionalCostPerConcept = 2500
  const traditionalMonthly = runsPerMonth * traditionalCostPerConcept
  const savings = traditionalMonthly - monthlyCost
  const savingsPercent = traditionalMonthly > 0 ? ((savings / traditionalMonthly) * 100) : 0

  const renderNode = (id: string) => {
    const node = NODES.find(n => n.id === id)
    if (!node) return null
    return (
      <div className={`arch-node ${selected === id ? 'active' : ''}`} onClick={() => setSelected(selected === id ? null : id)}>
        <div className="arch-node-icon">
          {node.icon ? <img src={node.icon} alt={node.name} /> : <span className="user-emoji">{node.emoji}</span>}
        </div>
        <div className="arch-node-label">
          {node.name}
          {node.sublabel && <div className="arch-node-sublabel">{node.sublabel}</div>}
        </div>
      </div>
    )
  }

  return (
    <div className="arch-page">
      {/* Sticky Header */}
      <div className="arch-topbar">
        <div className="arch-topbar-left">
          <Link href="/"><img src="/awslogo.png" alt="AWS" style={{ height: '28px', opacity: 0.9, cursor: 'pointer' }} /></Link>
          <span className="arch-topbar-title">The Food Lab</span>
          <span className="arch-topbar-subtitle">Architecture</span>
        </div>
        <Link href="/demo" className="arch-back-btn">← Back to Demo</Link>
      </div>

      {/* Hero + Stats */}
      <div className="arch-hero">
        <h1>Serverless Architecture</h1>
        <p>
          AI-powered product development built entirely on AWS serverless services.
          Scales from one to thousands of concurrent users with zero infrastructure management.
        </p>
        <div className="arch-stats">
          <div className="arch-stat">
            <div className="arch-stat-value">100%</div>
            <div className="arch-stat-label">Serverless</div>
          </div>
          <div className="arch-stat">
            <div className="arch-stat-value">&lt;2min</div>
            <div className="arch-stat-label">End to End</div>
          </div>
          <div className="arch-stat">
            <div className="arch-stat-value">~£0.14</div>
            <div className="arch-stat-label">Per Run</div>
          </div>
          <div className="arch-stat">
            <div className="arch-stat-value">2</div>
            <div className="arch-stat-label">AI Models</div>
          </div>
        </div>
      </div>

      {/* Architecture Diagram */}
      <div className="arch-diagram-section">
        <div className="arch-section-title">System Architecture</div>
        <div className="arch-diagram-wrapper">
          <div className="arch-diagram-flow">
            {/* User */}
            {renderNode('user')}

            <span className="arch-arrow">→</span>

            {/* CDN */}
            {renderNode('cloudfront')}

            <span className="arch-arrow">→</span>

            {/* API Gateway */}
            {renderNode('apigateway')}

            <span className="arch-arrow">→</span>

            {/* Compute */}
            {renderNode('lambda')}

            {/* Fan-out arrows */}
            <div className="arch-arrow-stack">
              <span className="arch-arrow">↗</span>
              <span className="arch-arrow">→</span>
              <span className="arch-arrow">↘</span>
            </div>

            {/* AI + Storage stack */}
            <div className="arch-node-stack">
              {renderNode('bedrock-claude')}
              {renderNode('bedrock-sd')}
              {renderNode('s3-artifacts')}
            </div>

            {/* Shared Services */}
            <div className="arch-shared">
              <div className="arch-shared-label">Shared Services</div>
              {renderNode('cognito')}
              {renderNode('cloudwatch')}
            </div>
          </div>

          {/* Detail Panel - shows below diagram when a node is clicked */}
          {selectedNode && (
            <div className="arch-detail">
              <div className="arch-detail-header">
                {selectedNode.icon && <img src={selectedNode.icon} alt={selectedNode.name} />}
                <div>
                  <span className="arch-detail-name">{selectedNode.name}</span>
                  <span className="arch-detail-cat">{selectedNode.category}</span>
                </div>
              </div>
              <div className="arch-detail-body">{selectedNode.description}</div>
              {Object.keys(selectedNode.specs).length > 0 && (
                <div className="arch-detail-specs">
                  {Object.entries(selectedNode.specs).map(([key, val]) => (
                    <div key={key} className="arch-detail-spec">
                      <div className="arch-detail-spec-label">{key}</div>
                      <div className="arch-detail-spec-value">{val}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Benefits */}
      <div className="arch-benefits-section">
        <div className="arch-section-title">Why This Architecture</div>
        <div className="arch-benefits-grid">
          {[
            { icon: '⚡', title: 'Auto-Scaling', desc: 'Handles 1 to 1000+ concurrent demos without config changes' },
            { icon: '💰', title: 'Pay Per Use', desc: 'No idle costs — ~£0.08 per complete demo run' },
            { icon: '🚀', title: 'Fast', desc: 'Parallel AI calls deliver full results in under 2 minutes' },
            { icon: '🔒', title: 'Secure', desc: 'Cognito auth, encrypted storage, CloudFront OAC, managed infrastructure' },
            { icon: '🧠', title: 'Multi-Model AI', desc: 'Claude Sonnet 4.5 for text, Stable Diffusion 3.5 Large for images via Amazon Bedrock' },
            { icon: '📊', title: 'Observable', desc: 'CloudWatch dashboards, logs, and alarms out of the box' },
          ].map((b, idx) => (
            <div key={idx} className="arch-benefit">
              <div className="arch-benefit-icon">{b.icon}</div>
              <h3>{b.title}</h3>
              <p>{b.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Unit Economics */}
      <div className="arch-economics-section">
        <div className="arch-section-title">Cost to Run</div>

        {/* Cost Breakdown */}
        <div className="arch-econ-grid">
          <div className="arch-econ-card">
            <div className="arch-econ-card-title">AWS Cost per Run</div>
            <div className="arch-econ-breakdown">
              <div className="arch-econ-row">
                <span>Claude Sonnet 4.5 (~5 calls)</span>
                <span>£0.02</span>
              </div>
              <div className="arch-econ-row">
                <span>SD 3.5 Large (3 images)</span>
                <span>£0.10</span>
              </div>
              <div className="arch-econ-row">
                <span>CloudFront + Lambda</span>
                <span>£0.01</span>
              </div>
              <div className="arch-econ-row">
                <span>Cognito + S3 Storage</span>
                <span>&lt;£0.01</span>
              </div>
              <div className="arch-econ-row arch-econ-total">
                <span>Total Cost per Run</span>
                <span>~£0.14</span>
              </div>
            </div>
          </div>

          <div className="arch-econ-card">
            <div className="arch-econ-card-title">Traditional Approach</div>
            <div className="arch-econ-breakdown">
              <div className="arch-econ-row">
                <span>Agency concept development</span>
                <span>£1,500–£3,000</span>
              </div>
              <div className="arch-econ-row">
                <span>Packaging design (per concept)</span>
                <span>£500–£1,500</span>
              </div>
              <div className="arch-econ-row">
                <span>Market research & pricing</span>
                <span>£300–£800</span>
              </div>
              <div className="arch-econ-row">
                <span>Timeline</span>
                <span>2–4 weeks</span>
              </div>
              <div className="arch-econ-row arch-econ-total">
                <span>Estimated per concept</span>
                <span>~£2,500</span>
              </div>
            </div>
          </div>

          <div className="arch-econ-card">
            <div className="arch-econ-card-title">Cost Comparison</div>
            <div className="arch-econ-margin-visual">
              <div className="arch-econ-margin-bar-bg">
                <div className="arch-econ-margin-bar-fill" style={{ width: `${Math.min(savingsPercent, 100)}%` }} />
              </div>
              <div className="arch-econ-margin-value">{savingsPercent.toFixed(1)}% cost reduction</div>
            </div>
            <div className="arch-econ-breakdown" style={{ marginTop: '0.75rem' }}>
              <div className="arch-econ-row">
                <span>AI-powered (this tool)</span>
                <span>£{costPerRun.toFixed(2)}</span>
              </div>
              <div className="arch-econ-row">
                <span>Traditional approach</span>
                <span>£{traditionalCostPerConcept.toLocaleString()}</span>
              </div>
              <div className="arch-econ-row">
                <span>Saving per concept</span>
                <span style={{ color: '#10b981' }}>£{(traditionalCostPerConcept - costPerRun).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="arch-econ-row">
                <span>Time saved</span>
                <span style={{ color: '#10b981' }}>2–4 weeks → 2 mins</span>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Calculator */}
        <div className="arch-econ-calculator">
          <div className="arch-econ-calc-title">Monthly Cost Estimator</div>
          <div className="arch-econ-sliders">
            <div className="arch-econ-slider-group">
              <div className="arch-econ-slider-label">
                <span>Product ideation runs per month</span>
                <span className="arch-econ-slider-value">{runsPerMonth.toLocaleString()}</span>
              </div>
              <input type="range" min="10" max="10000" step="10" value={runsPerMonth}
                onChange={(e) => setRunsPerMonth(Number(e.target.value))}
                className="arch-slider" />
              <div className="arch-econ-slider-range">
                <span>10</span><span>10,000</span>
              </div>
            </div>
          </div>

          <div className="arch-econ-results">
            <div className="arch-econ-result">
              <div className="arch-econ-result-label">Monthly AWS Cost</div>
              <div className="arch-econ-result-value" style={{ color: '#3b82f6' }}>£{monthlyCost.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
            </div>
            <div className="arch-econ-result">
              <div className="arch-econ-result-label">Annual AWS Cost</div>
              <div className="arch-econ-result-value" style={{ color: '#3b82f6' }}>£{annualCost.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
            </div>
            <div className="arch-econ-result">
              <div className="arch-econ-result-label">Traditional Cost</div>
              <div className="arch-econ-result-value" style={{ color: '#f59e0b' }}>£{traditionalMonthly.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
            </div>
            <div className="arch-econ-result">
              <div className="arch-econ-result-label">Monthly Savings</div>
              <div className="arch-econ-result-value" style={{ color: '#10b981' }}>{savingsPercent.toFixed(1)}%</div>
            </div>
          </div>

          {/* Scale visualization */}
          <div className="arch-econ-scale">
            <div className="arch-econ-scale-title">AI Tool vs Traditional Cost at Scale</div>
            <div className="arch-econ-scale-bars">
              {[10, 50, 100, 500, 1000].map(runs => {
                const aiCost = runs * costPerRun
                const tradCost = runs * traditionalCostPerConcept
                const maxVal = 1000 * traditionalCostPerConcept
                return (
                  <div key={runs} className="arch-econ-scale-item">
                    <div className="arch-econ-scale-bar-container">
                      <div className="arch-econ-scale-bar cost" style={{ height: `${Math.max((aiCost / maxVal) * 100, 0.5)}%` }} title={`AI: £${aiCost.toLocaleString()}`} />
                      <div className="arch-econ-scale-bar revenue" style={{ height: `${(tradCost / maxVal) * 100}%` }} title={`Traditional: £${tradCost.toLocaleString()}`} />
                    </div>
                    <div className="arch-econ-scale-label">{runs >= 1000 ? `${runs/1000}k` : runs} runs</div>
                  </div>
                )
              })}
            </div>
            <div className="arch-econ-scale-legend">
              <span><span className="arch-econ-dot cost" /> AI Tool (AWS)</span>
              <span><span className="arch-econ-dot revenue" /> Traditional</span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="arch-footer">
        Built with AWS Serverless Services · Powered by Amazon Bedrock · <Link href="/demo">Try the Demo</Link>
      </div>
    </div>
  )
}
