export function SessionFields({
  session,
}: {
  session?: {
    title: string;
    description: string;
    minutes: number;
    price_pence: number;
  };
}) {
  return (
    <>
      <label>
        Session name
        <input
          name="title"
          required
          maxLength={80}
          defaultValue={session?.title}
        />
      </label>
      <label>
        Description
        <textarea
          name="description"
          maxLength={500}
          rows={3}
          defaultValue={session?.description}
        />
      </label>
      <label>
        Length
        <select name="minutes" defaultValue={session?.minutes || 30}>
          {[15, 30, 60].map((m) => (
            <option key={m} value={m}>
              {m} minutes
            </option>
          ))}
        </select>
      </label>
      <label>
        Price (£)
        <input
          name="price"
          type="number"
          min="0.01"
          max="9999.99"
          step="0.01"
          required
          defaultValue={session ? session.price_pence / 100 : undefined}
        />
      </label>
    </>
  );
}
