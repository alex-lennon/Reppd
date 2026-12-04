import Link from "next/link";
import { notFound } from "next/navigation";
import { findAthlete } from "@/lib/athlete-data";
import { getTrainingOffers } from "@/lib/training-offers";
import { money } from "@/lib/athletes";
import styles from "@/app/editorial.module.css";
import profileStyles from "./athlete-profile-page.module.css";

export async function AthleteProfilePage({ slug }: { slug: string }) {
  const a = await findAthlete(slug);
  if (!a) notFound();
  const isDemo = a.id.startsWith("homepage-demo-");
  const consultation = a.consultations[0];
  const featuredAchievement = a.achievements.find((achievement) => achievement.trim());
  const offers = isDemo ? [] : await getTrainingOffers(a.id);
  const canBook = !isDemo && consultation;
  return (
    <div className={`profile-page page-wrap ${styles.profile}`}>
      <div className="profile-breadcrumb">
        <Link href="/">← All athletes</Link>
      </div>
      <div className="profile-grid">
        <div className="profile-main">
          <div className="profile-title">
            <h1>{a.name}.</h1>
            {a.headline.trim().toLowerCase() !== a.sport && <p>{a.headline}</p>}
            {featuredAchievement && featuredAchievement.trim() !== a.headline.trim() && (
              <p>{featuredAchievement}</p>
            )}
          </div>
          <div className={`profile-photo ${profileStyles.photo}`}>
            {a.image ? (
              <img
                src={a.image}
                alt={a.name}
                style={{ objectPosition: a.imagePosition }}
              />
            ) : (
              <div className="profile-photo-placeholder" aria-hidden="true">
                <span>ATHLETE PROFILE</span>
                <strong>{a.name}</strong>
              </div>
            )}
          </div>
          {(canBook || offers.length > 0) && (
            <div className={profileStyles.actions}>
              {canBook && (
                <Link className={profileStyles.booking}
                  href={`/book/${consultation.id}`}>
                  <strong>BOOK A {consultation.minutes}-MINUTE 1:1 CALL</strong>
                  <span>{money(consultation.pricePence)}</span>
                </Link>
              )}
            {offers.length > 0 && (
              <section className={styles.profileOffers} aria-labelledby="profile-training-offers">
                <h2 id="profile-training-offers">Training plans &amp; coaching</h2>
                <div className={styles.profileOfferList}>
                {offers.map(offer => (
                  <Link className={styles.profileOfferCard} key={offer.key}
                    href={`/${encodeURIComponent(a.slug)}/training?${new URLSearchParams({ offer: offer.key })}`}>
                    <span className={styles.profileOfferName}>
                      <strong>{offer.name}</strong>
                      <span>{offer.weeks === null ? "Monthly" : `${offer.weeks} weeks`}</span>
                    </span>
                    <span className={styles.profileOfferPrice}>{money(offer.pricePence)}{offer.weeks === null && " / mo"}</span>
                    <span className={styles.profileOfferArrow} aria-hidden="true">→</span>
                  </Link>
                ))}
                </div>
              </section>
            )}
            </div>
          )}
          {a.gallery.length > 0 && (
            <div
              className="profile-gallery"
              aria-label={`${a.name} profile photos`}
            >
              {a.gallery.map((path, index) => (
                <img
                  key={path}
                  src={`/athlete-profile-media/${encodeURIComponent(a.id)}/photo?path=${encodeURIComponent(path)}`}
                  alt={`${a.name} profile photo ${index + 1}`}
                />
              ))}
            </div>
          )}
          {a.profileVideo && (
            <video
              className="profile-video"
              controls
              preload="metadata"
              src={a.profileVideo}
              aria-label={`${a.name} profile video`}
            />
          )}
          {isDemo && (
            <p className="profile-demo-note">
              Demo placeholder · fictional listing · £80 per hour · not bookable
            </p>
          )}
          <section className="profile-about">
            <p>{a.bio}</p>
          </section>
          {a.askAbout && (
            <section className="profile-ask-about">
              <h2>WHAT CAN RUNNERS ASK YOU ABOUT?</h2>
              <p>{a.askAbout}</p>
            </section>
          )}
          <section className="profile-achievements">
            {!!a.achievements.length && (
              <ul>
                {a.achievements.map((x) => (
                  <li key={x}>
                    <span aria-hidden="true">↗</span>
                    {x}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
