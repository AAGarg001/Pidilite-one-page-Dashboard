import { ArrowLeft } from 'lucide-react'
import './upcoming.css'

const pages: Record<string,string> = {
  '#packaging': 'Plastic Packaging Dashboard',
  '#consumption': 'Plastic Packaging Consumption',
  '#upload': 'Data Upload',
}

export function Upcoming({route}:{route:string}){
  return <main className="upcoming">
    <section>
      <div className="upcoming-art">
        <h1>Upcoming</h1>
      </div>
      <h2>{pages[route] ?? 'Packaging Analytics'}</h2>
      <p>This section is under development.</p>
      <a href="#dashboard"><ArrowLeft/> Back to Dashboard</a>
    </section>
  </main>
}
