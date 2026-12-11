(() => {
  const list = document.getElementById("leaderboard-page-list");
  const podium = document.getElementById("leaderboard-podium");
  const currentPanel = document.getElementById("leaderboard-current-user");
  const subtitle = document.getElementById("ranking-subtitle");
  const tabsWrap = document.getElementById("leaderboard-category-tabs");
  if (!list || !podium) return;

  const currentUser = (
    sessionStorage.getItem("rlc_current_user") ||
    localStorage.getItem("rlc_remembered_user") ||
    ""
  ).toLowerCase();

  let activeSort = "xp";

  const safe = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (ch) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[ch],
    );

  const getAvatarForUser = (username) => {
    const key = String(username || "").toLowerCase();
    try {
      const stored = localStorage.getItem(`rlc_avatar_${key}`);
      if (stored) return stored;
    } catch (_) {}
    return "";
  };

  const avatarStyle = (av) =>
    av
      ? `style="background-image:url('${String(av).startsWith("data:") ? av : `assets/avatars/${String(av).replace(/[^a-zA-Z0-9_-]/g, "")}.png`}');background-size:cover;background-position:center"`
      : "";

  const playerAvatar = (row, extra = "") => {
    const av = getAvatarForUser(row.username);
    const label = row.displayName || row.username || "U";
    return `<span class="leaderboard-player-avatar ${extra}" ${avatarStyle(av)}>${av ? "" : safe(label.charAt(0).toUpperCase())}</span>`;
  };

  const isCurrent = (row) =>
    Boolean(currentUser && String(row.username || "").toLowerCase() === currentUser);

  function renderPodium(entries) {
    if (!entries.length) {
      podium.innerHTML = [
        { rank: 2, cls: "silver" },
        { rank: 1, cls: "gold" },
        { rank: 3, cls: "bronze" },
      ]
        .map(
          (item) =>
            `<article class="podium-card ${item.cls} podium-placeholder"><div class="podium-crown"><i data-lucide="crown"></i></div><div class="podium-placeholder-avatar"><i data-lucide="user-round"></i></div><div class="podium-rank">${item.rank}</div><h2>Belum ada peserta</h2><strong class="podium-xp">${activeSort === "badges" ? "— Badge" : "— XP"}</strong></article>`,
        )
        .join("");
      return;
    }

    const slots = [
      { row: entries[1], defaultRank: 2, cls: "silver" },
      { row: entries[0], defaultRank: 1, cls: "gold" },
      { row: entries[2], defaultRank: 3, cls: "bronze" },
    ].filter((item) => item.row);

    podium.innerHTML = slots
      .map((item) => {
        const r = item.row;
        const primaryMetric =
          activeSort === "badges"
            ? `${Number(r.badgeCount || 0).toLocaleString("id-ID")} Badge`
            : `${Number(r.totalXp || 0).toLocaleString("id-ID")} XP`;
        const secondaryMetric =
          activeSort === "badges"
            ? `${Number(r.totalXp || 0).toLocaleString("id-ID")} XP`
            : `${Number(r.badgeCount || 0).toLocaleString("id-ID")} Badge`;
        return `<article class="podium-card ${item.cls}">
          <div class="podium-crown"><i data-lucide="crown"></i></div>
          <div class="podium-avatar-wrap">${playerAvatar(r, "podium-avatar")}<div class="podium-rank">${r.rank}</div></div>
          <h2 title="@${safe(r.username)}">${safe(r.username)}</h2>
          <strong class="podium-xp">${primaryMetric}</strong>
          <span class="podium-badges">${secondaryMetric}</span>
        </article>`;
      })
      .join("");
  }

  function renderList(entries, currentEntry) {
    if (subtitle) {
      subtitle.textContent =
        activeSort === "badges"
          ? "Diurutkan berdasarkan Jumlah Badge tertinggi"
          : "Diurutkan berdasarkan Total XP tertinggi";
    }

    if (!entries.length) {
      list.innerHTML =
        '<p class="leaderboard-empty">Belum ada data peringkat pengguna.</p>';
      if (currentPanel) currentPanel.hidden = true;
      return;
    }

    list.innerHTML = entries
      .map((row) => {
        const current = isCurrent(row);
        return `<article class="leaderboard-page-row leaderboard-page-row-4col ${current ? "is-current" : ""}">
          <span class="leaderboard-page-rank">#${row.rank}</span>
          ${playerAvatar(row)}
          <span class="leaderboard-page-name">
            ${safe(row.username)}
            ${row.displayName && row.displayName !== row.username ? `<span class="leaderboard-handle">${safe(row.displayName)}</span>` : ""}
            ${current ? "<small>(Kamu)</small>" : ""}
          </span>
          <strong>${Number(row.totalXp || 0).toLocaleString("id-ID")} XP</strong>
          <span class="leaderboard-metric-badge">${Number(row.badgeCount || 0).toLocaleString("id-ID")} Badge</span>
        </article>`;
      })
      .join("");

    if (currentPanel) {
      if (currentEntry) {
        currentPanel.hidden = false;
        currentPanel.innerHTML = `
          <span class="current-user-rank">#${currentEntry.rank}</span>
          ${playerAvatar(currentEntry, "current-user-avatar")}
          <span class="current-user-name">${safe(currentEntry.username)} <small>(Kamu)</small></span>
          <strong>${Number(currentEntry.totalXp || 0).toLocaleString("id-ID")} XP</strong>
          <span class="current-user-badges">${Number(currentEntry.badgeCount || 0).toLocaleString("id-ID")} Badge</span>
        `;
      } else {
        currentPanel.hidden = true;
      }
    }
  }

  async function loadLeaderboard() {
    list.innerHTML =
      '<p class="leaderboard-empty">Memuat data leaderboard...</p>';
    podium.innerHTML = "";
    if (currentPanel) currentPanel.hidden = true;

    try {
      const response = await fetch(
        `/api/leaderboard?sort=${encodeURIComponent(activeSort)}`,
        { credentials: "same-origin", cache: "no-store" },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Leaderboard tidak dapat ditampilkan.");
      }
      const entries = Array.isArray(data.entries) ? data.entries : [];
      renderPodium(entries);
      renderList(entries, data.currentUser || null);
    } catch (err) {
      renderPodium([]);
      list.innerHTML = `<p class="leaderboard-empty">${safe(err.message || "Leaderboard tidak dapat ditampilkan.")}</p>`;
      if (currentPanel) currentPanel.hidden = true;
    }
    if (window.lucide) window.lucide.createIcons();
  }

  tabsWrap?.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-sort]");
    if (!tab) return;
    const nextSort = tab.dataset.sort === "badges" ? "badges" : "xp";
    if (nextSort === activeSort) return;
    activeSort = nextSort;
    tabsWrap.querySelectorAll("[data-sort]").forEach((btn) => {
      const isActive = btn === tab;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });
    loadLeaderboard();
  });

  loadLeaderboard();
})();
