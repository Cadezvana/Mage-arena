/** Public server standings on the main menu; opening it never joins a match. */
export function createHonorBoard({ list, status, refreshButton, fetcher = fetch }) {
  let activeRequest = false;
  let lastSuccess = 0;
  async function refresh() {
    if (activeRequest) return;
    activeRequest = true;
    refreshButton.disabled = true;
    if (!lastSuccess) status.textContent = 'Loading standings…';
    try {
      const response = await fetcher('/api/honor', { cache: 'no-store' });
      if (!response.ok) throw new Error('Standings unavailable');
      const result = await response.json();
      if (!Array.isArray(result.leaderboard)) throw new Error('Invalid standings');
      list.replaceChildren();
      for (const entry of result.leaderboard.slice(0, 10)) {
        const row = document.createElement('li');
        const rank = document.createElement('span'); rank.className = 'menu-honor-rank'; rank.textContent = String(entry.rank);
        const name = document.createElement('span'); name.className = 'menu-honor-name'; name.textContent = entry.name;
        if (entry.title) {
          const title = document.createElement('small'); title.textContent = entry.title; name.append(title);
        }
        const score = document.createElement('strong'); score.textContent = String(entry.honor);
        row.append(rank, name, score); list.append(row);
      }
      status.textContent = result.leaderboard.length ? 'Ranked by Honor · top 10' : 'No Honor earned yet. Be the first!';
      lastSuccess = Date.now();
    } catch {
      status.textContent = lastSuccess ? 'Could not refresh standings. Showing the last update.' : 'Standings unavailable. Start the arena server and refresh.';
    } finally {
      activeRequest = false;
      refreshButton.disabled = false;
    }
  }
  refreshButton.addEventListener('click', refresh);
  return { refresh };
}
