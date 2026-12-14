import { Link, Redirect, Route, Router, Switch } from 'wouter'
import { useHashLocation } from 'wouter/use-hash-location'
import HomePage from './pages/HomePage'
import TransferLinePage from './pages/transfer-line'
import CircularFlowPage from './pages/circular-flow'
import SimpleEconomyPage from './pages/simple-economy'
import NotFoundPage from './pages/NotFoundPage'

function App() {
  return (
    <Router hook={useHashLocation}>
      <nav>
        <Link href="/">Home</Link> | <Link href="/transfer-line">Transfer Line</Link> |{' '}
        <Link href="/circular-flow">Circular Flow</Link> |{' '}
        <Link href="/simple-economy">Simple Economy</Link>
      </nav>
      <Switch>
        <Route path="/" component={HomePage} />
        <Route path="/transfer-line" component={TransferLinePage} />
        {/* 舊網址:移轉線頁原本在 /diagram */}
        <Route path="/diagram">
          <Redirect to="/transfer-line" replace />
        </Route>
        <Route path="/circular-flow" component={CircularFlowPage} />
        <Route path="/simple-economy" component={SimpleEconomyPage} />
        <Route component={NotFoundPage} />
      </Switch>
    </Router>
  )
}

export default App
