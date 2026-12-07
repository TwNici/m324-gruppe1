import type { HistoryEntry } from "../history.ts";

type HistoryProps = {
  entries: HistoryEntry[];
  onSelect: (result: string) => void;
  onClear: () => void;
};

function History({ entries, onSelect, onClear }: HistoryProps) {
  return (
    <section className="history">
      <h3>History</h3>
      {entries.length === 0 ? (
        <p>No calculations yet</p>
      ) : (
        <>
          <ol>
            {entries.map((entry, index) => (
              <li key={index}>
                <button onClick={() => onSelect(entry.result)}>
                  {entry.expression} = {entry.result}
                </button>
              </li>
            ))}
          </ol>
          <button onClick={onClear}>Clear history</button>
        </>
      )}
    </section>
  );
}

export default History;
