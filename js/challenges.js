(() => {
    const $ = (id) => document.getElementById(id);

    const esc = (s) =>
        String(s ?? "").replace(
            /[&<>"']/g,
            (c) =>
                ({
                    "&": "&amp;",
                    "<": "&lt;",
                    ">": "&gt;",
                    '"': "&quot;",
                    "'": "&#39;",
                })[c],
        );

    const icon = (name) => `<i data-lucide="${name}" aria-hidden="true"></i>`;

    function refreshIcons() {
        if (window.lucide) window.lucide.createIcons();
    }

    let toastTimer;
    function showToast(msg) {
        const t = $("challenge-toast");
        if (!t) return;
        t.textContent = msg;
        t.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
    }

    async function api(url, options = {}) {
        const response = await fetch(url, {
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json",
                ...(options.headers || {}),
            },
            ...options,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            const err = new Error(data.error || "Permintaan ke server gagal.");
            err.status = response.status;
            err.data = data;
            throw err;
        }
        return data;
    }

    function formatDateTime(iso) {
        if (!iso) return "Tanpa batas waktu";
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return "Tanpa batas waktu";
        return d.toLocaleString("id-ID", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    }

    function toDatetimeLocalValue(iso) {
        if (!iso) return "";
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return "";
        const pad = (n) => String(n).padStart(2, "0");
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    let challenges = [];
    let badges = [];
    let canManage = false;
    let canSubmit = false;
    let currentUser = null;
    let searchTerm = "";
    let statusFilter = "all";
    let active = null;
    let editingChallengeId = null;
    let pendingDeleteId = null;
    let selectedThumbnail = "";
    let isLoading = true;
    let loadError = "";

    const adminActions = $("challenge-admin-actions");
    const modal = $("challenge-modal-backdrop");
    const deleteModal = $("challenge-delete-modal");
    const criteriaList = $("admin-challenge-criteria-list");
    const draftFilterBtn = $("filter-draft-btn");

    function isCompleted(c) {
        return c.userProgress?.status === "completed";
    }

    function isInProgress(c) {
        return c.userProgress?.status === "in_progress";
    }

    function effectiveStatusLabel(c) {
        if (c.effectiveStatus === "draft") return "Draft";
        if (c.effectiveStatus === "ended") return "Berakhir";
        if (isCompleted(c)) return "Selesai";
        return "Aktif";
    }

    function effectiveStatusClass(c) {
        if (c.effectiveStatus === "draft") return "draft";
        if (c.effectiveStatus === "ended") return "ended";
        if (isCompleted(c)) return "completed";
        return "published";
    }

    function updateStats() {
        const visibleChallenges = challenges.filter(
            (c) => c.effectiveStatus !== "draft",
        );
        const done = visibleChallenges.filter(isCompleted).length;
        const working = visibleChallenges.filter(isInProgress).length;
        const todo = visibleChallenges.filter(
            (c) => !isCompleted(c) && !isInProgress(c) && c.effectiveStatus === "published",
        ).length;
        $("total-count").textContent = visibleChallenges.length;
        $("done-count").textContent = done;
        $("working-count").textContent = working;
        $("todo-count").textContent = todo;
    }

    function populateBadgeSelect(selectedId = "") {
        const select = $("admin-challenge-badge");
        if (!select) return;
        const current = selectedId || "";
        select.innerHTML =
            '<option value="">Tidak ada badge khusus</option>' +
            badges
                .map(
                    (b) =>
                        `<option value="${esc(b.id)}">${esc(b.name)} (${esc(b.rarity)})</option>`,
                )
                .join("");
        select.value = current;
    }

    function addCriterionRow(name = "", pattern = "") {
        if (!criteriaList) return;
        const row = document.createElement("div");
        row.className = "challenge-criterion-row";
        row.innerHTML = `<label>Kriteria yang diperiksa *<input class="criterion-name" required maxlength="140" placeholder="Contoh: Menggunakan event Touched" value="${esc(name)}"></label><label>Pola kode (RegExp) *<input class="criterion-pattern" required maxlength="180" placeholder="Contoh: \\.Touched" value="${esc(pattern)}"></label><button type="button" class="remove-criterion" aria-label="Hapus kriteria">${icon("trash-2")}</button>`;
        row
            .querySelector(".remove-criterion")
            .addEventListener("click", () => row.remove());
        criteriaList.appendChild(row);
        refreshIcons();
    }

    function openAdminModal(challengeToEdit = null) {
        if (!canManage) return;
        editingChallengeId = challengeToEdit ? Number(challengeToEdit.id) : null;
        $("challenge-admin-form").reset();
        criteriaList.innerHTML = "";
        $("challenge-form-error").classList.remove("visible");
        $("challenge-form-error").textContent = "";

        if (challengeToEdit) {
            $("challenge-modal-title").textContent = "Edit Challenge";
            $("admin-challenge-title").value = challengeToEdit.title || "";
            $("admin-challenge-level").value = challengeToEdit.level || "Pemula";
            $("admin-challenge-desc").value = challengeToEdit.description || "";
            $("admin-challenge-instructions").value =
                challengeToEdit.instructions || "";
            $("admin-challenge-location").value =
                challengeToEdit.scriptLocation || "ServerScriptService / NPC";
            $("admin-challenge-starter").value =
                challengeToEdit.starterCode || "-- Tulis kode Luau di sini\n";
            $("admin-challenge-test-notes").value =
                challengeToEdit.testNotes || "";
            $("admin-challenge-xp").value = String(challengeToEdit.rewardXp ?? 100);
            $("admin-challenge-attempts").value = String(
                challengeToEdit.maxAttempts ?? 0,
            );
            $("admin-challenge-deadline").value = toDatetimeLocalValue(
                challengeToEdit.deadline,
            );
            $("admin-challenge-status").value = challengeToEdit.status || "published";
            populateBadgeSelect(challengeToEdit.rewardBadgeId || "");
            selectedThumbnail = challengeToEdit.thumbnail || "";
            if (selectedThumbnail) {
                $("admin-challenge-thumbnail-image").src = selectedThumbnail;
                $("admin-challenge-thumbnail-preview").hidden = false;
            } else {
                $("admin-challenge-thumbnail-preview").hidden = true;
                $("admin-challenge-thumbnail-image").removeAttribute("src");
            }
            const criteria = Array.isArray(challengeToEdit.criteria)
                ? challengeToEdit.criteria
                : [];
            if (criteria.length) {
                criteria.forEach((item) =>
                    addCriterionRow(item.name || "", item.pattern || ""),
                );
            } else {
                addCriterionRow();
            }
        } else {
            $("challenge-modal-title").textContent = "Tambah Challenge";
            addCriterionRow("Menggunakan event Touched", "\\.Touched");
            addCriterionRow("Mencari Humanoid karakter", "Humanoid");
            addCriterionRow("Memberikan damage", "TakeDamage");
            $("admin-challenge-xp").value = "100";
            $("admin-challenge-attempts").value = "0";
            $("admin-challenge-deadline").value = "";
            $("admin-challenge-status").value = "published";
            populateBadgeSelect("");
            selectedThumbnail = "";
            $("admin-challenge-thumbnail").value = "";
            $("admin-challenge-thumbnail-preview").hidden = true;
            $("admin-challenge-thumbnail-image").removeAttribute("src");
        }

        modal.classList.remove("hidden");
        modal.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
        $("admin-challenge-title").focus();
        refreshIcons();
    }

    function closeAdminModal() {
        modal.classList.add("hidden");
        modal.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "";
        editingChallengeId = null;
    }

    function openDeleteModal(challenge) {
        if (!canManage || !challenge) return;
        pendingDeleteId = Number(challenge.id);
        $("challenge-delete-name").textContent = challenge.title;
        deleteModal.classList.remove("hidden");
        deleteModal.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
        refreshIcons();
    }

    function closeDeleteModal() {
        deleteModal.classList.add("hidden");
        deleteModal.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "";
        pendingDeleteId = null;
    }

    async function saveAdminChallenge(event) {
        event.preventDefault();
        if (!canManage) return;
        const errorEl = $("challenge-form-error");
        const submitBtn = $("save-challenge-submit");
        errorEl.classList.remove("visible");

        const title = $("admin-challenge-title").value.trim();
        const desc = $("admin-challenge-desc").value.trim();
        const instructions = $("admin-challenge-instructions").value.trim();
        const rawXp = $("admin-challenge-xp").value;
        const rewardXp = Number(rawXp);

        if (!title) {
            errorEl.textContent = "Judul challenge wajib diisi.";
            errorEl.classList.add("visible");
            $("admin-challenge-title").focus();
            return;
        }
        if (!desc) {
            errorEl.textContent = "Deskripsi challenge wajib diisi.";
            errorEl.classList.add("visible");
            $("admin-challenge-desc").focus();
            return;
        }
        if (!instructions) {
            errorEl.textContent = "Instruksi pengerjaan wajib diisi.";
            errorEl.classList.add("visible");
            $("admin-challenge-instructions").focus();
            return;
        }
        if (
            rawXp === "" ||
            !Number.isInteger(rewardXp) ||
            rewardXp < 0 ||
            rewardXp > 100000
        ) {
            errorEl.textContent =
                "Reward XP harus berupa bilangan bulat valid dan tidak negatif.";
            errorEl.classList.add("visible");
            $("admin-challenge-xp").focus();
            return;
        }

        const criteria = [
            ...criteriaList.querySelectorAll(".challenge-criterion-row"),
        ].map((row) => ({
            name: row.querySelector(".criterion-name").value.trim(),
            pattern: row.querySelector(".criterion-pattern").value.trim(),
        }));
        if (!criteria.length || criteria.some((c) => !c.name || !c.pattern)) {
            errorEl.textContent =
                "Setiap kriteria pengujian wajib memiliki nama dan pola RegExp.";
            errorEl.classList.add("visible");
            return;
        }
        for (const item of criteria) {
            try {
                new RegExp(item.pattern, "i");
            } catch (_) {
                errorEl.textContent = `Pola RegExp tidak valid pada kriteria "${item.name}".`;
                errorEl.classList.add("visible");
                return;
            }
        }

        const deadlineRaw = $("admin-challenge-deadline").value;
        let deadlineIso = null;
        if (deadlineRaw) {
            const parsedDate = new Date(deadlineRaw);
            if (Number.isNaN(parsedDate.getTime())) {
                errorEl.textContent = "Format batas waktu (deadline) tidak valid.";
                errorEl.classList.add("visible");
                return;
            }
            deadlineIso = parsedDate.toISOString();
        }

        const payload = {
            title,
            level: $("admin-challenge-level").value,
            category: "Lainnya",
            thumbnail: selectedThumbnail,
            description: desc,
            instructions,
            scriptLocation: $("admin-challenge-location").value,
            starterCode:
                $("admin-challenge-starter").value || "-- Tulis kode Luau di sini\n",
            criteria,
            testNotes: $("admin-challenge-test-notes").value.trim(),
            rewardXp,
            rewardBadgeId: $("admin-challenge-badge").value || null,
            maxAttempts: Number($("admin-challenge-attempts").value) || 0,
            deadline: deadlineIso,
            status: $("admin-challenge-status").value,
        };

        submitBtn.disabled = true;
        const originalHtml = submitBtn.innerHTML;
        submitBtn.textContent = "Menyimpan...";

        try {
            const url = editingChallengeId
                ? `/api/challenges/${editingChallengeId}`
                : "/api/challenges";
            const method = editingChallengeId ? "PUT" : "POST";
            const res = await api(url, { method, body: JSON.stringify(payload) });
            closeAdminModal();
            await loadChallenges(false);
            if (
                active &&
                res.challenge &&
                Number(active.id) === Number(res.challenge.id) &&
                !$("challenge-detail-view").classList.contains("hidden")
            ) {
                const updated = challenges.find(
                    (c) => Number(c.id) === Number(res.challenge.id),
                );
                if (updated) detail(updated);
            }
            showToast(res.message || "Challenge berhasil disimpan.");
        } catch (err) {
            errorEl.textContent = err.message || "Gagal menyimpan challenge.";
            errorEl.classList.add("visible");
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalHtml;
            refreshIcons();
        }
    }

    async function confirmDeleteChallenge() {
        if (!canManage || !pendingDeleteId) return;
        const confirmBtn = $("confirm-delete-challenge");
        confirmBtn.disabled = true;
        const oldHtml = confirmBtn.innerHTML;
        confirmBtn.textContent = "Menghapus...";
        try {
            const deletedId = pendingDeleteId;
            await api(`/api/challenges/${deletedId}`, { method: "DELETE" });
            closeDeleteModal();
            if (active && Number(active.id) === deletedId) {
                active = null;
                setView("challenge-list-view");
            }
            await loadChallenges(false);
            showToast("Challenge berhasil dihapus.");
        } catch (err) {
            showToast(err.message || "Challenge gagal dihapus.");
        } finally {
            confirmBtn.disabled = false;
            confirmBtn.innerHTML = oldHtml;
            refreshIcons();
        }
    }

    function filteredChallenges() {
        return challenges.filter((c) => {
            const matchesSearch =
                `${c.title} ${c.description} ${c.category} ${c.level}`
                    .toLowerCase()
                    .includes(searchTerm.toLowerCase());
            if (!matchesSearch) return false;
            if (statusFilter === "published") return c.effectiveStatus === "published";
            if (statusFilter === "completed") return isCompleted(c);
            if (statusFilter === "ended") return c.effectiveStatus === "ended";
            if (statusFilter === "draft") return c.effectiveStatus === "draft";
            return true;
        });
    }

    function renderCards() {
        const grid = $("challenge-grid");
        if (isLoading) {
            grid.innerHTML =
                '<div class="challenge-loading-state">Memuat daftar challenge dari server...</div>';
            return;
        }
        if (loadError) {
            grid.innerHTML = `<div class="empty-state challenge-empty-state">${icon("alert-circle")}<h3>Gagal Memuat Challenges</h3><p>${esc(loadError)}</p><button type="button" class="primary-action" id="retry-load-challenges" style="margin-top:12px">Coba Lagi</button></div>`;
            refreshIcons();
            $("retry-load-challenges")?.addEventListener("click", () =>
                loadChallenges(true),
            );
            return;
        }

        const list = filteredChallenges();
        grid.innerHTML = list.length
            ? list
                  .map((c) => {
                      const statusCls = effectiveStatusClass(c);
                      const statusLbl = effectiveStatusLabel(c);
                      const buttonLabel = isCompleted(c)
                          ? "Lihat Lagi"
                          : c.effectiveStatus === "ended"
                            ? "Detail"
                            : isInProgress(c)
                              ? "Lanjutkan"
                              : "Detail";
                      const badgeChip = c.rewardBadge
                          ? `<span class="challenge-mini-chip"><img src="${esc(c.rewardBadge.iconUrl)}" alt="">${esc(c.rewardBadge.name)}</span>`
                          : "";
                      const deadlineChip = c.deadline
                          ? `<span class="challenge-mini-chip ${c.effectiveStatus === "ended" ? "expired" : ""}">${icon("clock")} ${esc(formatDateTime(c.deadline))}</span>`
                          : "";
                      const adminBar = canManage
                          ? `<div class="challenge-card-admin-bar"><button type="button" data-edit="${c.id}">${icon("pencil")} Edit</button><button type="button" class="danger" data-delete="${c.id}">${icon("trash-2")} Hapus</button></div>`
                          : "";

                      return `<article class="challenge-card">
                        <div class="challenge-card-art">
                            ${c.thumbnail ? `<img class="challenge-card-thumbnail" src="${esc(c.thumbnail)}" alt="Thumbnail ${esc(c.title)}" loading="lazy">` : icon("code-2")}
                            <span class="challenge-level">${esc(c.level)}</span>
                            <span class="challenge-status-pill ${statusCls}">${esc(statusLbl)}</span>
                        </div>
                        <div class="challenge-card-body">
                            <h3>${esc(c.title)}</h3>
                            <p>${esc(c.description)}</p>
                            <div class="challenge-card-badges">
                                ${badgeChip}
                                ${deadlineChip}
                            </div>
                            <div class="challenge-meta">
                                <span class="xp-tag">${icon("star")} ${c.rewardXp} XP</span>
                                <button class="challenge-action ${isCompleted(c) || c.effectiveStatus !== "published" ? "secondary" : ""}" data-open="${c.id}">${buttonLabel} ${icon("chevron-right")}</button>
                            </div>
                            ${adminBar}
                        </div>
                    </article>`;
                  })
                  .join("")
            : challenges.length
              ? '<div class="empty-state">Challenge tidak ditemukan. Coba kata kunci atau filter lain.</div>'
              : `<div class="empty-state challenge-empty-state">${icon("flag")}<h3>Belum ada challenges</h3><p>${canManage ? "Klik Tambah Challenge untuk membuat tantangan pertama." : "Challenge akan muncul di sini setelah Mentor menambahkannya."}</p></div>`;

        updateStats();
        refreshIcons();
    }

    function setView(id) {
        [
            "challenge-list-view",
            "challenge-detail-view",
            "challenge-work-view",
            "challenge-result-view",
        ].forEach((v) => $(v).classList.toggle("hidden", v !== id));
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function goList() {
        setView("challenge-list-view");
        renderCards();
    }

    async function detail(c) {
        if (!c) return;
        try {
            const res = await api(`/api/challenges/${c.id}`);
            if (res.challenge) {
                c = res.challenge;
                const idx = challenges.findIndex((x) => Number(x.id) === Number(c.id));
                if (idx >= 0) challenges[idx] = c;
            }
        } catch (_) {}

        active = c;
        setView("challenge-detail-view");

        const statusLbl = effectiveStatusLabel(c);
        const isEnded = c.effectiveStatus === "ended";
        const isDraft = c.effectiveStatus === "draft";
        const badgeHtml = c.rewardBadge
            ? `<div class="detail-reward-badge">
                <img src="${esc(c.rewardBadge.iconUrl)}" alt="${esc(c.rewardBadge.name)}">
                <div>
                    <strong>Reward Badge: ${esc(c.rewardBadge.name)}</strong>
                    <small>${esc(c.rewardBadge.description)} (${esc(c.rewardBadge.rarity)})</small>
                </div>
               </div>`
            : "";

        let noticeHtml = "";
        if (isEnded) {
            noticeHtml = `<div class="challenge-notice danger"><strong>Challenge Sudah Berakhir</strong> — Batas waktu atau status challenge ini telah berakhir sehingga tidak dapat diikuti lagi.</div>`;
        } else if (isDraft) {
            noticeHtml = `<div class="challenge-notice warning"><strong>Mode Draft</strong> — Challenge ini belum dipublikasikan dan hanya dapat dilihat oleh Mentor/Admin.</div>`;
        } else if (!canSubmit && canManage) {
            noticeHtml = `<div class="challenge-notice"><strong>Mode Pratinjau Mentor/Admin</strong> — Kamu dapat meninjau instruksi dan workspace, sedangkan pengiriman hasil &amp; perolehan XP hanya berlaku untuk akun Learner.</div>`;
        } else if (!canSubmit) {
            noticeHtml = `<div class="challenge-notice warning"><strong>Akses Terbatas</strong> — Pengiriman penyelesaian challenge hanya tersedia untuk Learner.</div>`;
        } else if (isCompleted(c)) {
            noticeHtml = `<div class="challenge-notice"><strong>Challenge Selesai</strong> — Kamu telah menyelesaikan challenge ini dan memperoleh +${c.userProgress?.xpAwarded ?? c.rewardXp} XP. Kamu dapat meninjau atau mencoba ulang tanpa XP ganda.</div>`;
        }

        const adminDetailBtns = canManage
            ? `<div class="challenge-detail-admin-btns">
                <button type="button" class="challenge-action secondary" id="detail-edit-challenge">${icon("pencil")} Edit Challenge</button>
                <button type="button" class="challenge-action secondary" id="detail-delete-challenge" style="border-color:#743446;color:#ff9eab">${icon("trash-2")} Hapus</button>
               </div>`
            : "";

        let actionButtonHtml = "";
        if (isEnded && !canManage) {
            actionButtonHtml = `<button class="primary-action detail-start" disabled>Challenge Sudah Berakhir</button>`;
        } else if (canManage && !canSubmit) {
            actionButtonHtml = `<button class="primary-action detail-start" id="preview-workspace-btn">${icon("eye")} Pratinjau Workspace</button>`;
        } else if (canSubmit && !isEnded && !isDraft) {
            actionButtonHtml = `<button class="primary-action detail-start" data-start>${isCompleted(c) ? "Lihat / Coba Lagi" : isInProgress(c) ? "Lanjutkan Challenge" : "Mulai Challenge"} ${icon("play")}</button>`;
        }

        $("challenge-detail-view").innerHTML = `
            <div class="challenge-detail-header-actions">
                <button class="back-link" data-back>${icon("arrow-left")} Kembali ke Challenges</button>
                ${adminDetailBtns}
            </div>
            <div class="detail-top">
                <div class="detail-art">${c.thumbnail ? `<img src="${esc(c.thumbnail)}" alt="${esc(c.title)}">` : icon("code-2")}</div>
                <div>
                    <div class="detail-chips">
                        <span class="detail-chip">${esc(c.level)}</span>
                        <span class="detail-chip">Status: ${esc(statusLbl)}</span>
                        <span class="detail-chip">${esc(c.scriptLocation)}</span>
                        <span class="detail-chip">${icon("clock")} ${esc(formatDateTime(c.deadline))}</span>
                    </div>
                    <h2>${esc(c.title)}</h2>
                    <p>${esc(c.description)}</p>
                    <div class="detail-chips">
                        <span class="detail-chip">${icon("star")} ${c.rewardXp} XP</span>
                        <span class="detail-chip">${icon("repeat")} ${c.maxAttempts > 0 ? `Maks ${c.maxAttempts} percobaan` : "Percobaan tak terbatas"}</span>
                    </div>
                    ${badgeHtml}
                    <div class="detail-meta-footer">
                        Dibuat oleh <strong>${esc(c.mentorName)}</strong> · Diperbarui ${esc(formatDateTime(c.updatedAt || c.createdAt))}
                    </div>
                </div>
            </div>
            ${noticeHtml}
            <div class="detail-columns">
                <section class="detail-panel">
                    <h3>Instruksi Pengerjaan</h3>
                    <p style="white-space:pre-line">${esc(c.instructions)}</p>
                    ${c.testNotes ? `<div class="hint-box"><strong>Aturan Pengujian / Hasil yang Diharapkan</strong><br>${esc(c.testNotes)}</div>` : ""}
                </section>
                <section class="detail-panel">
                    <h3>Kriteria Penilaian</h3>
                    <div class="learning-list">
                        ${(c.criteria || []).map((x) => `<div>${icon("check-circle-2")}<span>${esc(x.name)}</span></div>`).join("")}
                    </div>
                </section>
            </div>
            ${actionButtonHtml}
        `;
        refreshIcons();

        $("detail-edit-challenge")?.addEventListener("click", () =>
            openAdminModal(active),
        );
        $("detail-delete-challenge")?.addEventListener("click", () =>
            openDeleteModal(active),
        );
        $("preview-workspace-btn")?.addEventListener("click", () =>
            openWorkspace(active, true),
        );
    }

    async function startAndOpenWorkspace(c) {
        if (!c) return;
        if (!canSubmit) {
            showToast("Hanya Learner yang dapat mengerjakan challenge.");
            return;
        }
        try {
            const res = await api(`/api/challenges/${c.id}/start`, {
                method: "POST",
                body: JSON.stringify({}),
            });
            c.userProgress = res.progress;
            const idx = challenges.findIndex((x) => Number(x.id) === Number(c.id));
            if (idx >= 0) challenges[idx] = c;
            openWorkspace(c, false);
        } catch (err) {
            showToast(err.message || "Gagal memulai challenge.");
        }
    }

    function openWorkspace(c, previewOnly = false) {
        active = c;
        const initialCode =
            (c.userProgress && c.userProgress.submittedCode) || c.starterCode || "";
        const attempts = Number(c.userProgress?.attemptsCount || 0);
        const maxAttempts = Number(c.maxAttempts || 0);
        const isEnded = c.effectiveStatus === "ended";

        setView("challenge-work-view");
        $("challenge-work-view").innerHTML = `
            <button class="back-link" data-detail>${icon("arrow-left")} Kembali ke Detail Challenge</button>
            <div class="workspace-head">
                <div>
                    <h2>${esc(c.title)}</h2>
                    <p>Tulis script Luau sesuai instruksi, uji kode, lalu kirim hasil pengerjaan.</p>
                </div>
                <span class="step-progress">${maxAttempts > 0 ? `PERCOBAAN: ${attempts} / ${maxAttempts}` : "LANGKAH 1 DARI 2 · TULIS KODE"}</span>
            </div>
            ${previewOnly ? '<div class="challenge-notice">Mode Pratinjau Mentor — Pengiriman jawaban dinonaktifkan untuk akun non-Learner.</div>' : ""}
            <div class="workspace-grid">
                <section class="instructions-panel">
                    <div class="panel-heading">${icon("book-open")} Instruksi <span class="detail-chip">Luau</span></div>
                    <div class="instruction-content">
                        <h3>Tugas kamu</h3>
                        <p style="white-space:pre-line">${esc(c.instructions)}</p>
                        <h3>Kriteria kelulusan</h3>
                        <ul>${(c.criteria || []).map((x) => `<li>${esc(x.name)}</li>`).join("")}</ul>
                        ${c.testNotes ? `<div class="hint-box"><strong>Hasil yang Diharapkan</strong><br>${esc(c.testNotes)}</div>` : ""}
                    </div>
                </section>
                <section class="editor-panel">
                    <div class="panel-heading"><span>${icon("file-code-2")} Script (${esc(c.scriptLocation)})</span><span class="detail-chip">Luau</span></div>
                    <textarea id="luau-editor" class="code-editor" spellcheck="false" aria-label="Editor kode Luau"></textarea>
                    <div class="editor-actions">
                        <button class="challenge-action secondary" id="reset-code" type="button">${icon("rotate-ccw")} Reset Kode</button>
                        <span class="spacer"></span>
                        <button class="challenge-action secondary" id="run-tests" type="button">${icon("play")} Jalankan Test</button>
                        ${!previewOnly && !isEnded ? `<button class="primary-action" id="submit-challenge" type="button">${icon("send")} Kirim Hasil Challenge</button>` : ""}
                    </div>
                    <div class="test-results" id="test-results" aria-live="polite"></div>
                </section>
            </div>
        `;
        $("luau-editor").value = initialCode;
        refreshIcons();

        $("run-tests")?.addEventListener("click", runDryCheck);
        $("submit-challenge")?.addEventListener("click", submitChallenge);
    }

    function renderTestResults(results, allPassed, customMessage = "", showSubmitHint = false) {
        const box = $("test-results");
        if (!box) return;
        const passedCount = results.filter((r) => r.pass).length;
        box.classList.add("visible");
        box.innerHTML = `
            <h4>${icon("list-checks")} Hasil Validasi (${passedCount}/${results.length})</h4>
            ${results.map((r) => `<div class="test-line ${r.pass ? "pass" : "fail"}">${icon(r.pass ? "check-circle-2" : "x-circle")}<span>${esc(r.name)}</span><strong>${r.pass ? "Lolos" : "Belum lolos"}</strong></div>`).join("")}
            <div class="test-summary ${allPassed ? "pass" : "fail"}">${esc(
                customMessage ||
                    (allPassed
                        ? "Semua kriteria terpenuhi! Klik Kirim Hasil Challenge untuk menyimpan progres dan klaim reward."
                        : "Masih ada kriteria yang belum terpenuhi. Perbaiki script lalu coba lagi."),
            )}</div>
            ${allPassed && showSubmitHint ? `<button class="primary-action" id="finish-challenge" type="button" style="width:100%;margin-top:12px">${icon("send")} Kirim &amp; Selesaikan Challenge</button>` : ""}
        `;
        refreshIcons();
        $("finish-challenge")?.addEventListener("click", submitChallenge);
    }

    async function runDryCheck() {
        const c = active;
        if (!c) return;
        const code = $("luau-editor").value;
        const btn = $("run-tests");
        btn.disabled = true;
        try {
            const res = await api(`/api/challenges/${c.id}/check`, {
                method: "POST",
                body: JSON.stringify({ code }),
            });
            renderTestResults(res.results || [], Boolean(res.passed), "", canSubmit);
        } catch (err) {
            const box = $("test-results");
            box.classList.add("visible");
            box.innerHTML = `<div class="test-summary fail">${esc(err.message)}</div>`;
        } finally {
            btn.disabled = false;
        }
    }

    async function submitChallenge() {
        const c = active;
        if (!c || !canSubmit) return;
        const code = $("luau-editor").value;
        const submitBtn = $("submit-challenge");
        const finishBtn = $("finish-challenge");
        if (submitBtn) submitBtn.disabled = true;
        if (finishBtn) finishBtn.disabled = true;

        try {
            const res = await api(`/api/challenges/${c.id}/submit`, {
                method: "POST",
                body: JSON.stringify({ code }),
            });
            await loadChallenges(false);
            const updated = challenges.find((x) => Number(x.id) === Number(c.id)) || c;
            active = updated;
            showCompletionResult(updated, res);
            showToast(res.message || "Challenge selesai!");
        } catch (err) {
            if (err.data && Array.isArray(err.data.results)) {
                renderTestResults(
                    err.data.results,
                    false,
                    err.message || "Penyelesaian challenge belum valid.",
                    false,
                );
            } else {
                const box = $("test-results");
                if (box) {
                    box.classList.add("visible");
                    box.innerHTML = `<div class="test-summary fail">${esc(err.message)}</div>`;
                }
            }
            showToast(err.message || "Pengiriman challenge gagal.");
        } finally {
            if (submitBtn) submitBtn.disabled = false;
            if (finishBtn) finishBtn.disabled = false;
        }
    }

    function showCompletionResult(c, res) {
        setView("challenge-result-view");
        const xpAwarded = Number(res.xpAwarded || 0);
        const alreadyCompleted = Boolean(res.alreadyCompleted);
        const badgesWon = Array.isArray(res.newlyAwardedBadges)
            ? res.newlyAwardedBadges
            : [];

        const badgeListHtml = badgesWon.length
            ? `<div class="completion-badges-list">
                ${badgesWon
                    .map(
                        (b) =>
                            `<div class="completion-badge-item"><img src="${esc(b.iconUrl)}" alt=""><span>Badge Baru: ${esc(b.name)}</span></div>`,
                    )
                    .join("")}
               </div>`
            : "";

        $("challenge-result-view").innerHTML = `
            <div class="completion-wrap">
                <div class="completion-icon">${icon("trophy")}</div>
                <h2>${alreadyCompleted ? "Challenge Terverifikasi!" : "Challenge Selesai!"}</h2>
                <p>Penyelesaian kamu untuk <strong>${esc(c.title)}</strong> telah divalidasi oleh server dan disimpan ke database.</p>
                <div class="completion-reward">
                    <div class="reward-box">${icon("star")} ${alreadyCompleted ? "XP Sudah Diklaim" : `+${xpAwarded} XP`}</div>
                    <div class="reward-box">${icon("award")} Total XP: ${Number(res.totalXp || 0).toLocaleString("id-ID")} XP</div>
                </div>
                ${badgeListHtml}
                <p style="font-size:12px">${esc(res.message || "")}</p>
                <div class="completion-buttons">
                    <button class="challenge-action secondary" id="result-detail" type="button">Lihat Detail</button>
                    <a class="challenge-action secondary" href="leaderboard.html" style="text-decoration:none">Lihat Leaderboard</a>
                    <button class="primary-action" id="result-list" type="button">Kembali ke Challenges ${icon("play")}</button>
                </div>
            </div>
        `;
        refreshIcons();
        $("result-detail").addEventListener("click", () => detail(active));
        $("result-list").addEventListener("click", goList);
    }

    async function loadChallenges(showLoadingState = true) {
        if (showLoadingState) {
            isLoading = true;
            loadError = "";
            renderCards();
        }
        try {
            const meRes = await api("/api/auth/me");
            currentUser = meRes.user;
            const role = String(currentUser?.role || "").toLowerCase();
            canManage = role === "admin";
            canSubmit = role === "learner";

            if (adminActions) adminActions.hidden = !canManage;
            if (draftFilterBtn) draftFilterBtn.hidden = !canManage;

            const [badgeRes, challengeRes] = await Promise.all([
                api("/api/badges"),
                api("/api/challenges"),
            ]);
            badges = Array.isArray(badgeRes.badges) ? badgeRes.badges : [];
            challenges = Array.isArray(challengeRes.challenges)
                ? challengeRes.challenges
                : [];
            populateBadgeSelect();
            isLoading = false;
            loadError = "";
        } catch (err) {
            isLoading = false;
            if (err.status === 401) {
                loadError = "Silakan login terlebih dahulu untuk melihat daftar challenge.";
            } else {
                loadError = err.message || "Gagal memuat challenge.";
            }
        }
        renderCards();
    }

    $("admin-challenge-thumbnail")?.addEventListener("change", (event) => {
        const file = event.target.files && event.target.files[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) {
            showToast("Pilih file gambar untuk thumbnail.");
            event.target.value = "";
            return;
        }
        if (file.size > 1.5 * 1024 * 1024) {
            showToast("Ukuran thumbnail maksimal 1,5 MB.");
            event.target.value = "";
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            selectedThumbnail = String(reader.result || "");
            $("admin-challenge-thumbnail-image").src = selectedThumbnail;
            $("admin-challenge-thumbnail-preview").hidden = !selectedThumbnail;
        };
        reader.readAsDataURL(file);
    });

    $("remove-challenge-thumbnail")?.addEventListener("click", () => {
        selectedThumbnail = "";
        $("admin-challenge-thumbnail").value = "";
        $("admin-challenge-thumbnail-preview").hidden = true;
        $("admin-challenge-thumbnail-image").removeAttribute("src");
    });

    $("add-challenge-button")?.addEventListener("click", () => openAdminModal(null));
    $("close-challenge-modal")?.addEventListener("click", closeAdminModal);
    $("cancel-challenge-modal")?.addEventListener("click", closeAdminModal);
    $("add-challenge-criterion")?.addEventListener("click", () =>
        addCriterionRow(),
    );
    $("challenge-admin-form")?.addEventListener("submit", saveAdminChallenge);
    modal?.addEventListener("click", (event) => {
        if (event.target === modal) closeAdminModal();
    });

    $("close-delete-challenge-modal")?.addEventListener("click", closeDeleteModal);
    $("cancel-delete-challenge")?.addEventListener("click", closeDeleteModal);
    $("confirm-delete-challenge")?.addEventListener("click", confirmDeleteChallenge);
    deleteModal?.addEventListener("click", (event) => {
        if (event.target === deleteModal) closeDeleteModal();
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            if (modal && !modal.classList.contains("hidden")) closeAdminModal();
            if (deleteModal && !deleteModal.classList.contains("hidden"))
                closeDeleteModal();
        }
    });

    $("challenge-search")?.addEventListener("input", (e) => {
        searchTerm = e.target.value;
        renderCards();
    });

    $("challenge-filters")?.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-filter]");
        if (!btn) return;
        statusFilter = btn.dataset.filter || "all";
        $("challenge-filters")
            .querySelectorAll(".filter")
            .forEach((f) => f.classList.toggle("active", f === btn));
        renderCards();
    });

    $("challenge-grid")?.addEventListener("click", (e) => {
        const editBtn = e.target.closest("[data-edit]");
        if (editBtn) {
            const c = challenges.find(
                (x) => Number(x.id) === Number(editBtn.dataset.edit),
            );
            if (c) openAdminModal(c);
            return;
        }
        const delBtn = e.target.closest("[data-delete]");
        if (delBtn) {
            const c = challenges.find(
                (x) => Number(x.id) === Number(delBtn.dataset.delete),
            );
            if (c) openDeleteModal(c);
            return;
        }
        const openBtn = e.target.closest("[data-open]");
        if (openBtn) {
            const c = challenges.find(
                (x) => Number(x.id) === Number(openBtn.dataset.open),
            );
            if (c) detail(c);
        }
    });

    document.addEventListener("click", (e) => {
        if (e.target.closest("[data-back]")) goList();
        if (e.target.closest("[data-start]")) startAndOpenWorkspace(active);
        if (e.target.closest("[data-detail]")) detail(active);
        if (e.target.closest("#reset-code") && active) {
            $("luau-editor").value = active.starterCode || "";
            $("test-results").classList.remove("visible");
        }
    });

    loadChallenges(true);
})();
