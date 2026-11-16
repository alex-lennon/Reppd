"use client";

import { useState } from "react";
import { enableAthleteByEmail } from "@/app/admin/actions";
import styles from "@/app/dashboard/dashboard.module.css";

type SignupAccount = {
  id: string;
  email: string;
  name: string;
  status: string;
  role: string;
};

const searchStyle = {
  width: "100%",
  maxWidth: "18rem",
  padding: "0.7rem 0.85rem",
  border: "1px solid #555",
  borderRadius: "0.5rem",
  background: "#111",
  color: "white",
} as const;

export function SignupAccountLists({
  initialAthletes,
  initialBuyers,
}: {
  initialAthletes: SignupAccount[];
  initialBuyers: SignupAccount[];
}) {
  const [athletes, setAthletes] = useState(initialAthletes);
  const [buyers, setBuyers] = useState(initialBuyers);
  const [athleteSearch, setAthleteSearch] = useState("");
  const [buyerSearch, setBuyerSearch] = useState("");
  const [busyEmail, setBusyEmail] = useState("");
  const [feedback, setFeedback] = useState("");

  const matches = (account: SignupAccount, search: string) => {
    const query = search.trim().toLowerCase();
    return !query || account.email.toLowerCase().includes(query) || account.name.toLowerCase().includes(query);
  };
  const filteredAthletes = athletes.filter((account) => matches(account, athleteSearch));
  const filteredBuyers = buyers.filter((account) => matches(account, buyerSearch));

  async function convertToAthlete(account: SignupAccount) {
    if (account.role !== "runner" || busyEmail) return;
    const confirmed = window.confirm(
      `Give athlete access to ${account.email}? This changes their account role. Their public profile will still need owner approval.`,
    );
    if (!confirmed) return;
    setBusyEmail(account.email);
    setFeedback("");
    const result = await enableAthleteByEmail(account.email);
    if (result.error) {
      setFeedback(result.error);
    } else {
      setBuyers((current) => current.filter((item) => item.id !== account.id));
      setAthletes((current) => [
        { ...account, role: "athlete", status: "Signed up" },
        ...current,
      ]);
      setFeedback(result.message || `${account.email} now has athlete access.`);
    }
    setBusyEmail("");
  }

  return (
    <>
      <section>
        <div style={{ display: "flex", gap: "1rem", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
          <h2>Athlete accounts ({athletes.length})</h2>
          <input
            type="search"
            aria-label="Search athlete accounts"
            placeholder="Search athlete accounts"
            value={athleteSearch}
            onChange={(event) => setAthleteSearch(event.target.value)}
            style={searchStyle}
          />
        </div>
        {!filteredAthletes.length && <p>No matching athlete accounts.</p>}
        <div className={styles.accountList}>
          {filteredAthletes.map((account) => (
            <div className={`${styles.row} ${styles.accountListRow}`} key={account.id}>
              <strong>{account.email}</strong>
              <p>{account.name}</p>
              <p>{account.status}</p>
            </div>
          ))}
        </div>
      </section>
      <section>
        <div style={{ display: "flex", gap: "1rem", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
          <h2>Buyer accounts ({buyers.length})</h2>
          <input
            type="search"
            aria-label="Search buyer accounts"
            placeholder="Search buyer accounts"
            value={buyerSearch}
            onChange={(event) => setBuyerSearch(event.target.value)}
            style={searchStyle}
          />
        </div>
        {!filteredBuyers.length && <p>No matching buyer accounts.</p>}
        <div className={styles.accountList}>
          {filteredBuyers.map((account) => (
            <div className={`${styles.row} ${styles.accountListRow}`} key={account.id}>
              <strong>{account.email}</strong>
              <p>{account.name}</p>
              <p>{account.status}</p>
              {account.role === "runner" ? (
                <>
                  <p>Converting grants athlete access; the public profile still needs approval.</p>
                  <button
                    className="button dark"
                    type="button"
                    disabled={!!busyEmail}
                    onClick={() => void convertToAthlete(account)}
                  >
                    {busyEmail === account.email ? "Updating…" : "Convert to athlete"}
                  </button>
                </>
              ) : (
                <p>Athlete conversion is unavailable for this account type.</p>
              )}
            </div>
          ))}
        </div>
        {feedback && <p role="status">{feedback}</p>}
      </section>
    </>
  );
}
