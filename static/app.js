(() => {
  const GENDER_LABELS = { male: "男", female: "女", other: "其他", unknown: "保密" };
  const GENERAL_IMAGES = {
    b11__yutianyu: "/static/assets/generals/b11__yutianyu.jpg",
    b11__wangsiyuan: "/static/assets/generals/b11__wangsiyuan.jpg",
  };
  const AUTH_CAPTIONS = {
    b11__yutianyu: { kingdom: "god", kingdomLabel: "神", title: "B11.001 · 身先士卒", name: "于天雨" },
    b11__wangsiyuan: { kingdom: "qun", kingdomLabel: "群", title: "B11.006 · 智谋绝代", name: "王思远" },
  };
  const MASCOT_KEY = "b11sha_mascot_general_v3";
  const WANG_CUTOUT = "/static/assets/generals/b11__wangsiyuan_cutout.png";
  const DYNAMIC_GENERALS = new Set(["b11__wangsiyuan", "b11__yutianyu"]);

  const state = {
    user: null,
    pendingUser: null,
    generals: [],
    rooms: [],
    myRoomId: null,
    players: [],
    page: "home",
    mascotId: localStorage.getItem(MASCOT_KEY) || "b11__yutianyu",
    showcaseMode: false,
    transitioning: false,
    pollTimer: null,
  };

  const els = {
    toast: document.getElementById("toast"),
    authView: document.getElementById("auth-view"),
    authBg: document.getElementById("auth-bg"),
    authChronoEl: document.getElementById("auth-chrono-stage"),
    authCaptionKingdom: document.getElementById("auth-caption-kingdom"),
    authCaptionTitle: document.getElementById("auth-caption-title"),
    authCaptionName: document.getElementById("auth-caption-name"),
    lobbyShell: document.getElementById("lobby-shell"),
    lobbyBg: document.getElementById("lobby-bg"),
    lobbyChronoEl: document.getElementById("lobby-chrono-stage"),
    showcaseBtn: document.getElementById("showcase-btn"),
    showcaseExitBtn: document.getElementById("showcase-exit-btn"),
    tabLogin: document.getElementById("tab-login"),
    tabRegister: document.getElementById("tab-register"),
    authModal: document.getElementById("auth-modal"),
    authModalBackdrop: document.getElementById("auth-modal-backdrop"),
    authModalClose: document.getElementById("auth-modal-close"),
    railLoginBtn: document.getElementById("rail-login-btn"),
    railRegisterBtn: document.getElementById("rail-register-btn"),
    railSwapBtn: document.getElementById("rail-swap-btn"),
    pressStartHint: document.getElementById("press-start-hint"),
    loginForm: document.getElementById("login-form"),
    registerForm: document.getElementById("register-form"),
    topbarProfileBtn: document.getElementById("topbar-profile-btn"),
    logoutBtn: document.getElementById("logout-btn"),
    navAvatar: document.getElementById("nav-avatar"),
    navNickname: document.getElementById("nav-nickname"),
    navGenderTag: document.getElementById("nav-gender-tag"),
    navRank: document.getElementById("nav-rank"),
    statRooms: document.getElementById("stat-rooms"),
    statPlayers: document.getElementById("stat-players"),
    statGenerals: document.getElementById("stat-generals"),
    mascotKingdom: document.getElementById("mascot-kingdom"),
    mascotTitle: document.getElementById("mascot-title"),
    mascotName: document.getElementById("mascot-name"),
    swapMascotBtn: document.getElementById("swap-mascot-btn"),
    homeActiveBanner: document.getElementById("home-active-banner"),
    homeActiveTitle: document.getElementById("home-active-title"),
    homeActiveSub: document.getElementById("home-active-sub"),
    homeReturnRoomBtn: document.getElementById("home-return-room-btn"),
    activeRoomPanel: document.getElementById("active-room-panel"),
    createRoomForm: document.getElementById("create-room-form"),
    roomName: document.getElementById("room-name"),
    roomMode: document.getElementById("room-mode"),
    roomCap: document.getElementById("room-cap"),
    refreshRoomsBtn: document.getElementById("refresh-rooms-btn"),
    roomsList: document.getElementById("rooms-list"),
    generalsGrid: document.getElementById("generals-grid"),
    refreshPlayersBtn: document.getElementById("refresh-players-btn"),
    playersList: document.getElementById("players-list"),
    avatarBox: document.getElementById("avatar-box"),
    profileNickname: document.getElementById("profile-nickname"),
    profileRankBadge: document.getElementById("profile-rank-badge"),
    profileAccount: document.getElementById("profile-account"),
    profileGender: document.getElementById("profile-gender"),
    profileAvatarLabel: document.getElementById("profile-avatar-label"),
    profileCreated: document.getElementById("profile-created"),
    profileUpdated: document.getElementById("profile-updated"),
    profileForm: document.getElementById("profile-form"),
    passwordForm: document.getElementById("password-form"),
    editNickname: document.getElementById("edit-nickname"),
    editRank: document.getElementById("edit-rank"),
    editGender: document.getElementById("edit-gender"),
    editAvatar: document.getElementById("edit-avatar"),
  };

  let toastTimer = null;
  function showToast(message, type = "ok") {
    els.toast.textContent = message;
    els.toast.className = `toast ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { els.toast.className = "toast hidden"; }, 3400);
  }

  async function api(path, options = {}) {
    if (window.B11Cloud) return window.B11Cloud.api(path, options);
    if (document.documentElement.dataset.cloud) throw new Error("云服务未加载，请刷新页面");
    const res = await fetch(path, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options,
    });
    let data = {};
    try { data = await res.json(); } catch { data = {}; }
    if (!res.ok) throw new Error(data.error || `请求失败 (${res.status})`);
    return data;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function addCorners(parent) {
    ["tl", "tr", "bl", "br"].forEach((pos) => parent.appendChild(el("span", `corner ${pos}`)));
  }

  function getGeneral(gid) {
    return state.generals.find((g) => g.id === gid) || null;
  }

  function resolveAvatarSrc(avatar) {
    const key = (avatar || "").trim();
    if (!key) return null;
    if (GENERAL_IMAGES[key]) return GENERAL_IMAGES[key];
    if (/^https?:\/\//i.test(key) || key.startsWith("/")) return key;
    return null;
  }

  function fillAvatar(container, avatar, fallbackName) {
    container.textContent = "";
    const src = resolveAvatarSrc(avatar);
    if (src) {
      const img = document.createElement("img");
      img.src = src;
      img.alt = fallbackName || "头像";
      img.onerror = () => { container.textContent = (fallbackName || "?").slice(0, 1); };
      container.appendChild(img);
    } else {
      container.textContent = (fallbackName || "?").slice(0, 1);
    }
  }

  function buildHpBar(hp, maxHp) {
    const bar = el("div", "hp-bar");
    bar.title = `体力 ${hp}/${maxHp}`;
    for (let i = 0; i < maxHp; i++) {
      const filled = i < hp;
      const low = filled && hp <= 1;
      bar.appendChild(el("span", `magatama${filled ? " filled" : ""}${low ? " low" : ""}`));
    }
    return bar;
  }

  function formToObject(form) {
    return Object.fromEntries(new FormData(form).entries());
  }

  const authChrono = window.ChronoStage ? new window.ChronoStage(els.authChronoEl, WANG_CUTOUT) : null;
  const lobbyChrono = window.ChronoStage ? new window.ChronoStage(els.lobbyChronoEl, WANG_CUTOUT) : null;

  // ── 背景与看板将 ──
  function setAuthBg(gid) {
    const isDynamic = DYNAMIC_GENERALS.has(gid) && authChrono;
    els.authView.classList.toggle("chrono-active", Boolean(isDynamic));
    els.authBg.classList.toggle("hidden", Boolean(isDynamic));
    if (authChrono) {
      if (isDynamic) authChrono.setTheme(gid);
      authChrono.setActive(Boolean(isDynamic));
    }
    if (!isDynamic) {
      const src = GENERAL_IMAGES[gid] || GENERAL_IMAGES.b11__yutianyu;
      els.authBg.style.backgroundImage = `url("${src}")`;
    }
    const cap = AUTH_CAPTIONS[gid] || AUTH_CAPTIONS.b11__yutianyu;
    if (els.authCaptionKingdom) {
      els.authCaptionKingdom.className = `kingdom-medallion ${cap.kingdom}`;
      els.authCaptionKingdom.textContent = cap.kingdomLabel;
    }
    if (els.authCaptionTitle) els.authCaptionTitle.textContent = cap.title;
    if (els.authCaptionName) els.authCaptionName.textContent = cap.name;
    document.querySelectorAll("[data-auth-bg]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.authBg === gid);
    });
  }

  function setMascot(gid) {
    const g = getGeneral(gid) || getGeneral("b11__yutianyu") || state.generals[0];
    if (!g) return;
    state.mascotId = g.id;
    localStorage.setItem(MASCOT_KEY, g.id);

    const isDynamic = DYNAMIC_GENERALS.has(g.id) && lobbyChrono;
    els.lobbyShell.classList.toggle("chrono-active", Boolean(isDynamic));
    els.lobbyBg.classList.toggle("hidden", Boolean(isDynamic));
    if (lobbyChrono) {
      if (isDynamic) lobbyChrono.setTheme(g.id);
      lobbyChrono.setActive(Boolean(isDynamic));
    }
    if (!isDynamic) {
      els.lobbyBg.style.backgroundImage = `url("${g.image}")`;
    }

    els.mascotKingdom.className = `kingdom-medallion ${g.kingdom}`;
    els.mascotKingdom.textContent = g.kingdom_label;
    els.mascotTitle.textContent = `${g.code} · ${g.title}`;
    els.mascotName.textContent = g.name;
    if (els.showcaseBtn) {
      els.showcaseBtn.classList.toggle("hidden", !isDynamic);
    }
    if (!isDynamic && state.showcaseMode) {
      setShowcaseMode(false);
    }
  }

  function setShowcaseMode(on) {
    state.showcaseMode = Boolean(on);
    els.lobbyShell.classList.toggle("showcase-mode", state.showcaseMode);
    els.lobbyChronoEl.classList.toggle("centered", state.showcaseMode);
    els.showcaseExitBtn.classList.toggle("hidden", !state.showcaseMode);
  }

  // ── 视图切换 ──
  function switchAuthTab(mode) {
    const isLogin = mode === "login";
    els.tabLogin.classList.toggle("active", isLogin);
    els.tabRegister.classList.toggle("active", !isLogin);
    els.loginForm.classList.toggle("hidden", !isLogin);
    els.registerForm.classList.toggle("hidden", isLogin);
  }

  function openAuthModal(mode = "login") {
    switchAuthTab(mode);
    els.authModal.classList.remove("hidden");
    const firstInput = (mode === "login" ? els.loginForm : els.registerForm).querySelector("input");
    if (firstInput) setTimeout(() => firstInput.focus(), 40);
  }

  function closeAuthModal() {
    els.authModal.classList.add("hidden");
  }

  function switchPage(page) {
    if (page !== "home" && state.showcaseMode) setShowcaseMode(false);
    state.page = page;
    els.lobbyShell.classList.toggle("dim-bg", page !== "home");
    document.querySelectorAll(".dock-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.page === page);
    });
    document.querySelectorAll(".page").forEach((sec) => {
      sec.classList.toggle("hidden", sec.id !== `page-${page}`);
    });
    if (page === "home" || page === "rooms") refreshRooms(true);
    if (page === "players") refreshPlayers();
    if (page === "generals") renderGenerals();
  }

  function startPolling() {
    stopPolling();
    state.pollTimer = setInterval(() => {
      if (state.user && (state.page === "home" || state.page === "rooms")) {
        refreshRooms(true);
      }
    }, 4000);
  }

  function stopPolling() {
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
  }

  // ── 渲染用户与统计 ──
  function renderUser() {
    const u = state.user;
    if (!u) return;
    fillAvatar(els.navAvatar, u.avatar, u.nickname);
    els.navNickname.textContent = u.nickname;
    els.navGenderTag.textContent = GENDER_LABELS[u.gender] || "";
    els.navRank.textContent = u.rank_tier;

    fillAvatar(els.avatarBox, u.avatar, u.nickname);
    els.profileNickname.textContent = u.nickname;
    els.profileRankBadge.textContent = u.rank_tier;
    els.profileAccount.textContent = u.account;
    els.profileGender.textContent = GENDER_LABELS[u.gender] || u.gender;
    const g = getGeneral(u.avatar);
    els.profileAvatarLabel.textContent = u.avatar
      ? `头像标识：${g ? `${g.name} (${u.avatar})` : u.avatar}`
      : "头像标识：未设置";
    els.profileCreated.textContent = u.created_at;
    els.profileUpdated.textContent = u.updated_at;

    els.editNickname.value = u.nickname;
    els.editRank.value = u.rank_tier;
    els.editGender.value = u.gender;
    els.editAvatar.value = u.avatar;
  }

  // ── 房间与牌桌 ──
  async function refreshRooms(silent = false) {
    try {
      const data = await api("/api/rooms");
      state.rooms = data.rooms;
      state.myRoomId = data.my_room_id;
      els.statRooms.textContent = String(state.rooms.length);
      renderRooms();
    } catch (err) {
      if (!silent) showToast(err.message, "error");
    }
  }

  function renderRooms() {
    const myRoom = state.rooms.find((r) => r.id === state.myRoomId) || null;
    renderActiveRoom(myRoom);

    if (myRoom) {
      els.homeActiveBanner.classList.remove("hidden");
      els.homeActiveTitle.textContent = `已在房间 #${myRoom.id} ${myRoom.name}`;
      els.homeActiveSub.textContent = `${myRoom.mode} · ${myRoom.player_count}/${myRoom.max_players} 人 · ${myRoom.status === "playing" ? "对局中" : "等待准备"}`;
    } else {
      els.homeActiveBanner.classList.add("hidden");
    }

    els.roomsList.textContent = "";
    if (!state.rooms.length) {
      els.roomsList.appendChild(el("div", "empty-state", "当前暂无对局房间，请在上方开启新房间或从主大厅选择模式。"));
      return;
    }

    state.rooms.forEach((room) => {
      const card = el("div", "room-card");
      const head = el("div", "room-card-head");
      head.appendChild(el("div", "room-card-title", `#${room.id} ${room.name}`));
      head.appendChild(
        el("span", `tag ${room.status === "playing" ? "crimson" : "ok"}`, room.status === "playing" ? "对局中" : "等待中")
      );
      card.appendChild(head);

      const meta = el("div", "room-meta");
      meta.appendChild(el("span", "", `模式：${room.mode}`));
      meta.appendChild(el("span", "", `人数：${room.player_count}/${room.max_players}`));
      card.appendChild(meta);

      const avatars = el("div", "room-avatars");
      room.players.forEach((p) => {
        const av = el("div", "avatar xs");
        av.title = `${p.nickname} (${p.rank_tier})`;
        fillAvatar(av, p.avatar, p.nickname);
        avatars.appendChild(av);
      });
      card.appendChild(avatars);

      const joinBtn = el("button", "sgs-btn ghost sm");
      joinBtn.type = "button";
      if (room.id === state.myRoomId) {
        joinBtn.textContent = "已在房间中";
        joinBtn.disabled = true;
      } else if (state.myRoomId !== null) {
        joinBtn.textContent = "请先离开当前房间";
        joinBtn.disabled = true;
      } else if (room.status !== "waiting") {
        joinBtn.textContent = "对局进行中";
        joinBtn.disabled = true;
      } else if (room.player_count >= room.max_players) {
        joinBtn.textContent = "已满员";
        joinBtn.disabled = true;
      } else {
        joinBtn.textContent = "入座加入";
        joinBtn.className = "sgs-btn gold sm";
        joinBtn.addEventListener("click", async () => {
          try {
            await api(`/api/rooms/${room.id}/join`, { method: "POST" });
            showToast(`已入座房间「${room.name}」`);
            await refreshRooms();
          } catch (err) { showToast(err.message, "error"); }
        });
      }
      card.appendChild(joinBtn);
      els.roomsList.appendChild(card);
    });
  }

  function renderActiveRoom(room) {
    const panel = els.activeRoomPanel;
    if (!room) {
      panel.className = "plaque active-room hidden";
      panel.textContent = "";
      return;
    }

    const isPlaying = room.status === "playing";
    const isHost = room.host_id === state.user.id;
    const me = room.players.find((p) => p.user_id === state.user.id);
    panel.className = `plaque active-room${isPlaying ? " playing" : ""}`;
    panel.textContent = "";
    addCorners(panel);

    const head = el("div", "panel-head");
    const titleWrap = el("div");
    titleWrap.appendChild(el("h2", "gold-title", `当前房间：#${room.id} ${room.name}`));
    titleWrap.appendChild(
      el("p", "muted-gold", `${room.mode} · ${room.player_count}/${room.max_players} 人 · ${isPlaying ? (room.player_count === 1 ? "单人演练中" : "对局进行中") : "等待全员准备"}`)
    );
    head.appendChild(titleWrap);
    head.appendChild(el("span", `tag ${isPlaying ? "crimson" : "ok"}`, isPlaying ? "激战中" : "备战中"));
    panel.appendChild(head);

    if (isPlaying && me && window.B11Cloud?.gamePath) {
      const link = el("a", "sgs-btn crimson", "进入无名杀");
      const url = new URL(window.B11Cloud.gamePath, location.origin);
      url.searchParams.set("room", room.id);
      link.href = url.href;
      panel.appendChild(link);
    }
    if (isPlaying && me) {
      const selected = getGeneral(me.selected_general) || state.generals[0];
      if (selected) {
        const stage = el("div", "table-stage");
        const frame = el("div", "sgs-card-frame");
        const img = document.createElement("img");
        img.src = selected.image;
        img.alt = selected.name;
        frame.appendChild(img);
        frame.appendChild(el("span", `kingdom-medallion sm ${selected.kingdom}`, selected.kingdom_label));
        stage.appendChild(frame);

        const info = el("div");
        const row = el("div", "general-head");
        row.appendChild(el("h2", "gold-title", `${selected.title} · ${selected.name}`));
        row.appendChild(el("span", "muted-gold", `${selected.code} · ${selected.gender_label} · 体力 ${selected.hp}/${selected.max_hp}`));
        info.appendChild(row);
        info.appendChild(buildHpBar(selected.hp, selected.max_hp));

        const skills = el("div", "skill-list");
        selected.skills.forEach((s) => {
          const item = el("div", "skill-item");
          item.appendChild(el("strong", "", `【${s.name}】`));
          item.appendChild(document.createTextNode(s.description));
          skills.appendChild(item);
        });
        info.appendChild(skills);
        stage.appendChild(info);
        panel.appendChild(stage);
      }
    }

    const seats = el("div", "seats-grid");
    room.players.forEach((p) => {
      const seat = el("div", "seat-card");
      const frame = el("div", "avatar-frame");
      const av = el("div", "avatar");
      fillAvatar(av, p.selected_general || p.avatar, p.nickname);
      frame.appendChild(av);
      seat.appendChild(frame);

      const info = el("div", "seat-info");
      const nameRow = el("div", "seat-name");
      nameRow.appendChild(el("span", "", p.nickname));
      if (p.user_id === room.host_id) nameRow.appendChild(el("span", "tag crimson", "房主"));
      nameRow.appendChild(el("span", `tag ${p.is_ready ? "ok" : ""}`, p.is_ready ? "已准备" : "未准备"));
      info.appendChild(nameRow);

      const gen = getGeneral(p.selected_general);
      info.appendChild(el("div", "seat-sub", `${p.rank_tier} · ${GENDER_LABELS[p.gender] || p.gender}`));
      info.appendChild(el("div", "seat-sub", `选将：${gen ? `${gen.name} (${gen.kingdom_label})` : "未选择"}`));
      seat.appendChild(info);
      seats.appendChild(seat);
    });
    panel.appendChild(seats);

    const actions = el("div", "room-actions");
    const left = el("div", "room-actions-left");
    const right = el("div", "room-actions-right");

    if (me && !isPlaying) {
      const select = document.createElement("select");
      const noneOpt = document.createElement("option");
      noneOpt.value = "";
      noneOpt.textContent = "— 选择出战武将 —";
      select.appendChild(noneOpt);
      state.generals.forEach((g) => {
        const opt = document.createElement("option");
        opt.value = g.id;
        opt.textContent = `${g.name} · ${g.kingdom_label} (${g.hp}/${g.max_hp})`;
        if (g.id === me.selected_general) opt.selected = true;
        select.appendChild(opt);
      });
      select.addEventListener("change", async () => {
        try {
          await api(`/api/rooms/${room.id}/me`, {
            method: "PATCH",
            body: JSON.stringify({ selected_general: select.value }),
          });
          await refreshRooms();
        } catch (err) { showToast(err.message, "error"); }
      });
      left.appendChild(select);

      const readyBtn = el("button", `sgs-btn ${me.is_ready ? "ghost" : "gold"}`, me.is_ready ? "取消准备" : "准备出战");
      readyBtn.type = "button";
      readyBtn.addEventListener("click", async () => {
        try {
          await api(`/api/rooms/${room.id}/me`, {
            method: "PATCH",
            body: JSON.stringify({ is_ready: !me.is_ready }),
          });
          await refreshRooms();
        } catch (err) { showToast(err.message, "error"); }
      });
      left.appendChild(readyBtn);
    }

    if (isHost && !isPlaying) {
      const allReady = room.players.every((p) => p.is_ready);
      const startBtn = el("button", "sgs-btn crimson", window.B11Cloud && !window.B11Cloud.gamePath ? "开始大厅演练" : room.player_count === 1 ? "开始单人演练" : "开始对局");
      startBtn.type = "button";
      startBtn.disabled = !allReady;
      startBtn.addEventListener("click", async () => {
        try {
          await api(`/api/rooms/${room.id}/start`, { method: "POST" });
          showToast(window.B11Cloud && !window.B11Cloud.gamePath ? "大厅演练已开始，尚未连接无名杀" : "战鼓已擂响，对局开始！");
          await refreshRooms();
        } catch (err) { showToast(err.message, "error"); }
      });
      right.appendChild(startBtn);
    }

    if (isHost && isPlaying) {
      const finishBtn = el("button", "sgs-btn gold", "鸣金收兵");
      finishBtn.type = "button";
      finishBtn.addEventListener("click", async () => {
        try {
          await api(`/api/rooms/${room.id}/finish`, { method: "POST" });
          showToast("已返回备战阶段");
          await refreshRooms();
        } catch (err) { showToast(err.message, "error"); }
      });
      right.appendChild(finishBtn);
    }

    const leaveBtn = el("button", "sgs-btn ghost", "离开房间");
    leaveBtn.type = "button";
    leaveBtn.addEventListener("click", async () => {
      try {
        await api(`/api/rooms/${room.id}/leave`, { method: "POST" });
        showToast("已离开房间");
        await refreshRooms();
      } catch (err) { showToast(err.message, "error"); }
    });
    right.appendChild(leaveBtn);

    actions.appendChild(left);
    actions.appendChild(right);
    panel.appendChild(actions);
  }

  // ── 武将一览 ──
  function renderGenerals() {
    els.generalsGrid.textContent = "";
    state.generals.forEach((g) => {
      const card = el("article", "general-showcase");
      const frame = el("div", "sgs-card-frame");
      const img = document.createElement("img");
      img.src = g.image;
      img.alt = g.name;
      frame.appendChild(img);
      frame.appendChild(el("span", `kingdom-medallion sm ${g.kingdom}`, g.kingdom_label));
      card.appendChild(frame);

      const body = el("div", "general-body");
      const head = el("div", "general-head");
      head.appendChild(el("h2", "gold-title", `${g.title} · ${g.name}`));
      body.appendChild(head);
      body.appendChild(el("div", "muted-gold sm", `${g.code} · ${g.gender_label} · 体力 ${g.hp}/${g.max_hp} · 设计：${g.designer}`));
      body.appendChild(buildHpBar(g.hp, g.max_hp));

      const skills = el("div", "skill-list");
      g.skills.forEach((s) => {
        const item = el("div", "skill-item");
        item.appendChild(el("strong", "", `【${s.name}】`));
        item.appendChild(document.createTextNode(s.description));
        skills.appendChild(item);
      });
      body.appendChild(skills);

      const foot = el("div", "general-foot");
      const isAvatar = state.user && state.user.avatar === g.id;
      const avBtn = el("button", `sgs-btn sm ${isAvatar ? "ghost" : "gold"}`, isAvatar ? "当前头像" : "设为头像");
      avBtn.type = "button";
      avBtn.disabled = isAvatar;
      avBtn.addEventListener("click", async () => {
        try {
          const { user } = await api("/api/me", { method: "PATCH", body: JSON.stringify({ avatar: g.id }) });
          state.user = user;
          renderUser();
          renderGenerals();
          showToast(`已将头像设为「${g.name}」`);
        } catch (err) { showToast(err.message, "error"); }
      });

      const isMascot = state.mascotId === g.id;
      const msBtn = el("button", `sgs-btn sm ${isMascot ? "ghost" : "crimson"}`, isMascot ? "当前看板" : "设为大厅看板");
      msBtn.type = "button";
      msBtn.disabled = isMascot;
      msBtn.addEventListener("click", () => {
        setMascot(g.id);
        renderGenerals();
        showToast(`大厅看板已切换为「${g.name}」`);
      });

      foot.appendChild(avBtn);
      foot.appendChild(msBtn);
      body.appendChild(foot);
      card.appendChild(body);
      els.generalsGrid.appendChild(card);
    });
  }

  // ── 群雄榜 ──
  async function refreshPlayers(silent = false) {
    try {
      const data = await api("/api/players");
      state.players = data.players;
      els.statPlayers.textContent = String(state.players.length);
      els.playersList.textContent = "";
      state.players.forEach((p, idx) => {
        const card = el("div", "player-card");
        const frame = el("div", "avatar-frame");
        const av = el("div", "avatar");
        fillAvatar(av, p.avatar, p.nickname);
        frame.appendChild(av);
        card.appendChild(frame);

        const info = el("div", "seat-info");
        const row = el("div", "seat-name");
        row.appendChild(el("span", "", `${idx + 1}. ${p.nickname}`));
        row.appendChild(el("span", "rank-ribbon", p.rank_tier));
        if (state.user && p.id === state.user.id) row.appendChild(el("span", "tag ok", "我"));
        info.appendChild(row);
        info.appendChild(el("div", "seat-sub", `账号：${p.account} · ${GENDER_LABELS[p.gender] || p.gender}`));
        card.appendChild(info);
        els.playersList.appendChild(card);
      });
    } catch (err) {
      if (!silent) showToast(err.message, "error");
    }
  }

  // ── 进入 / 退出大厅 ──
  async function enterLobby(user) {
    state.user = user;
    state.pendingUser = null;
    closeAuthModal();
    if (authChrono) authChrono.setActive(false);
    setMascot(state.mascotId);
    els.authView.classList.add("hidden");
    els.lobbyShell.classList.remove("hidden");
    renderUser();
    renderGenerals();
    switchPage("home");
    await Promise.all([refreshRooms(true), refreshPlayers(true)]);
    startPolling();
  }

  async function enterLobbyWithTransition(user) {
    if (state.transitioning) return;
    state.transitioning = true;
    closeAuthModal();
    try {
      if (window.playGearTransition) {
        await window.playGearTransition(() => enterLobby(user));
      } else {
        await enterLobby(user);
      }
    } finally {
      state.transitioning = false;
    }
  }

  function enterAuth() {
    state.user = null;
    stopPolling();
    closeAuthModal();
    if (state.showcaseMode) setShowcaseMode(false);
    if (lobbyChrono) lobbyChrono.setActive(false);
    els.lobbyShell.classList.add("hidden");
    els.authView.classList.remove("hidden");
    setAuthBg(state.mascotId);
    switchAuthTab("login");
  }

  // ── 事件绑定 ──
  document.querySelectorAll("[data-auth-bg]").forEach((btn) => {
    btn.addEventListener("click", () => setAuthBg(btn.dataset.authBg));
  });

  els.tabLogin.addEventListener("click", () => switchAuthTab("login"));
  els.tabRegister.addEventListener("click", () => switchAuthTab("register"));
  els.railLoginBtn.addEventListener("click", () => openAuthModal("login"));
  els.railRegisterBtn.addEventListener("click", () => openAuthModal("register"));
  if (els.railSwapBtn) {
    els.railSwapBtn.addEventListener("click", () => {
      const next = state.mascotId === "b11__yutianyu" ? "b11__wangsiyuan" : "b11__yutianyu";
      state.mascotId = next;
      localStorage.setItem(MASCOT_KEY, next);
      setAuthBg(next);
      showToast(`已切换为「${next === "b11__yutianyu" ? "于天雨 · 千本鸟居" : "王思远 · 司辰"}」动态主题`);
    });
  }
  els.authModalClose.addEventListener("click", closeAuthModal);
  els.authModalBackdrop.addEventListener("click", closeAuthModal);

  els.authView.addEventListener("click", async (e) => {
    if (!els.authModal.classList.contains("hidden")) return;
    if (e.target.closest(".auth-topbar, .auth-rail, .auth-modal")) return;
    if (state.pendingUser) {
      await enterLobbyWithTransition(state.pendingUser);
    } else {
      openAuthModal("login");
    }
  });

  els.topbarProfileBtn.addEventListener("click", () => switchPage("profile"));
  els.homeReturnRoomBtn.addEventListener("click", () => switchPage("rooms"));

  els.swapMascotBtn.addEventListener("click", () => {
    if (!state.generals.length) return;
    const idx = state.generals.findIndex((g) => g.id === state.mascotId);
    const next = state.generals[(idx + 1) % state.generals.length];
    setMascot(next.id);
    renderGenerals();
  });

  if (els.showcaseBtn) {
    els.showcaseBtn.addEventListener("click", () => setShowcaseMode(true));
  }
  if (els.showcaseExitBtn) {
    els.showcaseExitBtn.addEventListener("click", () => setShowcaseMode(false));
  }
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (state.showcaseMode) setShowcaseMode(false);
      if (!els.authModal.classList.contains("hidden")) closeAuthModal();
    }
  });

  document.querySelectorAll(".dock-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchPage(btn.dataset.page));
  });

  document.querySelectorAll("[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => switchPage(btn.dataset.goto));
  });

  document.querySelectorAll("[data-quick-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.quickMode;
      const cap = btn.dataset.quickCap;
      els.roomMode.value = mode;
      els.roomCap.value = cap;
      switchPage("rooms");
      if (!state.myRoomId) {
        els.roomName.value = `${state.user.nickname}的${mode}房`;
        els.roomName.focus();
        els.roomName.select();
        showToast(`已选中「${mode}」，可直接点击开启房间`);
      }
    });
  });

  document.querySelectorAll("[data-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.dataset.target);
      if (input) {
        input.value = btn.dataset.value;
        input.focus();
      }
    });
  });

  els.loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const { user } = await api("/api/login", { method: "POST", body: JSON.stringify(formToObject(els.loginForm)) });
      els.loginForm.reset();
      showToast(`恭迎主公 ${user.nickname} 回殿！`);
      await enterLobbyWithTransition(user);
    } catch (err) { showToast(err.message, "error"); }
  });

  els.registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const { user } = await api("/api/register", { method: "POST", body: JSON.stringify(formToObject(els.registerForm)) });
      els.registerForm.reset();
      document.getElementById("reg-rank").value = "未定级";
      showToast(`新兵入籍成功，欢迎 ${user.nickname}！`);
      await enterLobbyWithTransition(user);
    } catch (err) { showToast(err.message, "error"); }
  });

  els.logoutBtn.addEventListener("click", async () => {
    try {
      await api("/api/logout", { method: "POST" });
      state.pendingUser = null;
      showToast("已退出大厅");
      enterAuth();
    } catch (err) { showToast(err.message, "error"); }
  });

  els.createRoomForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const { room } = await api("/api/rooms", { method: "POST", body: JSON.stringify(formToObject(els.createRoomForm)) });
      els.createRoomForm.reset();
      showToast(`房间「${room.name}」已开启`);
      await refreshRooms();
    } catch (err) { showToast(err.message, "error"); }
  });

  els.refreshRoomsBtn.addEventListener("click", () => refreshRooms());
  els.refreshPlayersBtn.addEventListener("click", () => refreshPlayers());

  els.profileForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const { user } = await api("/api/me", { method: "PATCH", body: JSON.stringify(formToObject(els.profileForm)) });
      state.user = user;
      renderUser();
      renderGenerals();
      showToast("将印资料已保存");
    } catch (err) { showToast(err.message, "error"); }
  });

  els.passwordForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/me/password", { method: "POST", body: JSON.stringify(formToObject(els.passwordForm)) });
      els.passwordForm.reset();
      showToast("密令已更新");
    } catch (err) { showToast(err.message, "error"); }
  });

  async function bootstrap() {
    try {
      const { generals } = await api("/api/generals");
      state.generals = generals;
      els.statGenerals.textContent = String(generals.length);
    } catch { /* ignore */ }

    try {
      const { user } = await api("/api/me");
      state.pendingUser = user;
    } catch {
      state.pendingUser = null;
    }
    enterAuth();
  }

  bootstrap();
})();
