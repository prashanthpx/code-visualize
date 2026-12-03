import { findLanguage } from "./languages";
import { Home } from "./pages/Home";
import { Landing } from "./pages/Landing";
import { LessonPage } from "./pages/Lesson";
import { Playground } from "./pages/Playground";
import { href, useRoute } from "./router";
import { RunnerProvider } from "./trace/RunnerContext";
import { TopBar } from "./viz/parts";

export function App() {
  const route = useRoute();
  return (
    <RunnerProvider>
      {route.page === "landing" && <Landing />}
      {route.page === "lang" && <Home />}
      {route.page === "planned" && <Planned lang={route.lang} />}
      {route.page === "lesson" && <LessonPage id={route.id} />}
      {route.page === "play" && <Playground key={route.params.get("ex") ?? ""} params={route.params} />}
    </RunnerProvider>
  );
}

function Planned({ lang }: { lang: string }) {
  const name = findLanguage(lang)?.name ?? lang;
  return (
    <div className="app">
      <TopBar current="home" />
      <main className="page">
        <section className="hero">
          <h1>{name} is coming soon.</h1>
          <p>codeanima animates Python today. {name} lessons and a {name} playground are planned.</p>
          <div className="hero-actions">
            <a className="button primary" href={href.lang("python")}>
              Learn Python now →
            </a>
            <a className="button" href={href.home}>
              All languages
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}
