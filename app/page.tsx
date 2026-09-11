import Link from "next/link";
import { AthleteCard } from "@/components/athlete-card";
import { athletes } from "@/lib/athletes";
export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="tiny-cross">+</span> THE NEXT STEP IS A
            CONVERSATION
          </div>
          <h1>
            Learn from
            <br />
            the miles
            <br />
            <em>ahead.</em>
          </h1>
          <p>
            Real conversations with elite British runners.
            <br className="desktop-only" /> Their experience. Your next
            breakthrough.
          </p>
          <Link href="/athletes" className="button light">
            Find your athlete <span>↗</span>
          </Link>
          <div className="hero-meta">
            <span>01 / RUNNING, SHARED.</span>
            <span>UK ENDURANCE</span>
          </div>
        </div>
        <div className="hero-image">
          <img
            src="/images/hero.jpg"
            alt="A distance runner training on an outdoor track"
          />
          <div className="image-label">
            <span>EVERY RUNNER HAS A NEXT CHAPTER.</span>
            <span>MAKE IT YOURS.</span>
          </div>
          <span className="vertical-caption">
            REPPD / A DIFFERENT KIND OF RUNNING CONNECTION
          </span>
        </div>
      </section>
      <div className="ticker" aria-label="One to one. Runner to runner.">
        <span>ELITE EXPERIENCE.</span>
        <span className="asterisk">✳</span>
        <span>HUMAN CONNECTION.</span>
        <span className="asterisk">✳</span>
        <span>YOUR NEXT CHAPTER.</span>
      </div>
      <section className="featured section-pad">
        <div className="eyebrow">MEET THE PEOPLE BEHIND THE PERFORMANCES</div>
        <div className="section-heading">
          <h2>
            Different distances.
            <br />
            Same <em>obsession.</em>
          </h2>
          <Link href="/athletes" className="text-link">
            Explore all athletes ↗
          </Link>
        </div>
        <div className="athlete-grid">
          {athletes.map((a, i) => (
            <AthleteCard key={a.id} athlete={a} index={i} />
          ))}
        </div>
        <p className="demo-note">
          Preview roster · Fictional athletes and sample prices · Illustrative
          stock photography
        </p>
      </section>
      <section className="intro section-pad" id="how-it-works">
        <div className="eyebrow">01 — A LITTLE PERSPECTIVE GOES A LONG WAY</div>
        <div className="intro-grid">
          <h2>
            You do the miles.
            <br />
            <span className="muted">Don’t do it all alone.</span>
          </h2>
          <div>
            <p>
              The race nerves. The plateau. The question your training plan
              can’t answer. Talk to someone who’s been there, and taken it
              further.
            </p>
            <p>
              REPPD connects everyday runners with elite British athletes for
              focused, one-to-one video conversations.
            </p>
          </div>
        </div>
        <div className="steps">
          {[
            [
              "01",
              "Find your person.",
              "Discover a runner whose experience speaks to your next goal.",
            ],
            [
              "02",
              "Make time for progress.",
              "Choose a conversation that fits what you want to work on.",
            ],
            [
              "03",
              "Take it into your next run.",
              "Get a fresh perspective and practical ideas from someone who knows.",
            ],
          ].map(([n, title, desc]) => (
            <div key={n}>
              <span className="step-number">{n} /</span>
              <h3>{title}</h3>
              <p>{desc}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="home-discover section-pad">
        <div>
          <div className="eyebrow">DIFFERENT JOURNEYS. SHARED AMBITION.</div>
          <h2>
            Find someone
            <br />
            who gets your <em>goal.</em>
          </h2>
        </div>
        <div>
          <p>
            From your first confident 5K to the marathon you can’t stop thinking
            about. Explore the people behind the performances.
          </p>
          <Link href="/athletes" className="button dark">
            Meet the athletes <span>↗</span>
          </Link>
        </div>
      </section>
    </>
  );
}
