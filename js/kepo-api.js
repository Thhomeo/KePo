/* ============================================================
   kepo-api.js  –  Tulospalvelu.leijonat.fi data fetching
   KePo TeamID : 777807462
   Sarjakausi  : 2026  |  StatGroupID : 6844
   ============================================================ */

const KEPO = {
  TEAM_ID : '777807462',
  SEASON  : '2026',
  STGID   : '6844',
  API     : 'https://tulospalvelu.leijonat.fi/helpers/',

  /* corsproxy.io lisää CORS-otsakkeet tulospalvelun vastaukseen */
  PROXY   : 'https://corsproxy.io/?url=',

  /* --- Sisäinen POST-apufunktio --- */
  async _post(endpoint, params) {
    const target = encodeURIComponent(this.API + endpoint);
    const res = await fetch(this.PROXY + target, {
      method  : 'POST',
      headers : { 'Content-Type': 'application/x-www-form-urlencoded' },
      body    : new URLSearchParams(params).toString()
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  },

  /* --- Hae yhden pelipäivän ottelut --- */
  _fetchGameDay(dog) {
    return this._post('getGames.php', {
      dwl        : '0',
      season     : this.SEASON,
      stgid      : this.STGID,
      teamid     : '0',
      districtid : '0',
      gamedays   : '0',
      dog        : dog
    });
  },

  /* --- Hae kaikki KePon ottelut koko kaudelta ---
         Hakee jokaisen pelipäivän erikseen ja suodattaa KePon pelit. */
  async fetchGames() {
    /* 1. Hae kauden pelipäivät getStatGroup:sta */
    const sg = await this._post('../serie/helpers/getStatGroup.php', {
      stgid  : this.STGID,
      lid    : '71',
      did    : '4',
      season : this.SEASON
    });

    /* GameDates sisältää pelipäivät ISO-muodossa */
    const dates = sg.GameDays ?? sg.GameDates ?? sg.gameDays ?? [];

    if (!dates.length) {
      /* Varmuuskopio: hae KePon pelit suoraan teamid-suodatuksella */
      console.log('GameDays tyhjä – kokeillaan teamid-hakua ilman päivää');
      const fallback = await this._post('getGames.php', {
        dwl: '0', season: this.SEASON, stgid: this.STGID,
        teamid: this.TEAM_ID, districtid: '0', gamedays: '0'
      });
      console.log('Teamid-haku vastaus (avaimet):', Object.keys(Array.isArray(fallback) ? (fallback[0] ?? {}) : fallback));
      console.log('Teamid-haku otteluita:', (Array.isArray(fallback) ? fallback[0] : fallback)?.Games?.length ?? 0);
      return fallback;
    }

    console.log('GameDays löytyi:', dates.length, 'pelipäivää');

    /* 2. Hae jokainen pelipäivä rinnakkain */
    const results = await Promise.all(
      dates.map(d => {
        const dog = d.GameDate ?? d.Date ?? d.DateDB ?? d;
        return this._fetchGameDay(dog).catch(() => null);
      })
    );

    /* 3. Yhdistä kaikki ottelut yhdeksi taulukoksi */
    const allGames = [];
    results.forEach(r => {
      if (!r) return;
      const wrapper = Array.isArray(r) ? r[0] : r;
      const games   = wrapper?.Games ?? [];
      games.forEach(g => {
        if (g.HomeTeam === this.TEAM_ID || g.AwayTeam === this.TEAM_ID) {
          allGames.push(g);
        }
      });
    });

    /* Palautetaan samassa muodossa kuin yksittäinen päivä */
    return [{ Games: allGames }];
  },

  /* --- Hae KePon pelaajat ja tilastot --- */
  fetchPlayers() {
    return this._post('getPlayers.php', {
      season : this.SEASON,
      stgid  : this.STGID,
      teamid : this.TEAM_ID
    });
  }
};

/* ============================================================
   Apufunktiot
   ============================================================ */

/* Suomenkieliset kuukausien lyhenteet */
const FI_MONTHS = ['Tam','Hel','Maa','Huh','Tou','Kes','Hei','Elo','Syy','Lok','Mar','Jou'];

/* API palauttaa päivämäärät muodossa "dd.mm.yyyy" */
function parseFiDate(str) {
  if (!str) return new Date(NaN);
  const parts = str.split('.');
  if (parts.length === 3) return new Date(+parts[2], +parts[1] - 1, +parts[0]);
  return new Date(str); /* varmuuskopio ISO-muodolle */
}

function fiMonth(dateStr) {
  const d = parseFiDate(dateStr);
  return isNaN(d) ? '???' : FI_MONTHS[d.getMonth()];
}

function fiDay(dateStr) {
  const d = parseFiDate(dateStr);
  return isNaN(d) ? '??' : String(d.getDate()).padStart(2, '0');
}

/* API käyttää HomeTeam/AwayTeam (ei HomeTeamID) */
function isKepo(game) {
  return game.HomeTeam === KEPO.TEAM_ID ||
         game.AwayTeam === KEPO.TEAM_ID;
}

/* GameStatus "2" = pelattu */
function isPast(game) {
  return String(game.GameStatus) === '2';
}

function gameDate(game) {
  return game.GameDate ?? game.Date ?? '';
}

function gameTime(game) {
  return game.GameTime ?? game.Time ?? '';
}

/* API käyttää Abbrv-kenttää oikeana nimenä */
function homeTeam(game) {
  return game.HomeTeamAbbrv ?? game.HomeTeamName ?? '?';
}

function awayTeam(game) {
  return game.AwayTeamAbbrv ?? game.AwayTeamName ?? '?';
}

function homeGoals(game) {
  return game.HomeGoals ?? game.HomeScore ?? '?';
}

function awayGoals(game) {
  return game.AwayGoals ?? game.AwayScore ?? '?';
}

function rinkName(game) {
  return game.RinkName ?? game.Arena ?? game.Venue ?? game.Rink ?? '';
}

function kepoWon(game) {
  const hg = parseInt(homeGoals(game));
  const ag = parseInt(awayGoals(game));
  return game.HomeTeam === KEPO.TEAM_ID ? hg > ag : ag > hg;
}

/* Luo yhden ottelukortin HTML */
function gameCardHTML(game) {
  const date   = gameDate(game);
  const played = isPast(game);
  const won    = played && kepoWon(game);

  let resultHTML;
  if (played) {
    const hg = homeGoals(game), ag = awayGoals(game);
    const drawn = parseInt(hg) === parseInt(ag);
    const cls   = drawn ? 'result-t' : won ? 'result-w' : 'result-l';
    const label = drawn ? 'T' : won ? 'V' : 'H';
    resultHTML = `<span class="game-result ${cls}">${hg} – ${ag} ${label}</span>`;
  } else {
    resultHTML = `<span class="result-upcoming">Tulossa</span>`;
  }

  const rink = rinkName(game);
  const time = gameTime(game);
  const meta = [rink, time].filter(Boolean).join(' · ');

  return `
    <div class="game-card">
      <div class="game-date">
        <div class="month">${fiMonth(date)}</div>
        <div class="day">${fiDay(date)}</div>
      </div>
      <div class="game-info">
        <div class="teams">${homeTeam(game)} – ${awayTeam(game)}</div>
        ${meta ? `<div class="meta">${meta}</div>` : ''}
      </div>
      ${resultHTML}
    </div>`;
}

/* Näytä virheviesti CORS-eston tai muun ongelman yhteydessä */
function showApiError(containerId, seriesUrl) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = `
    <div class="info-box" style="background:#fff3cd; border-color:#f0b429; color:#7c4a00;">
      ⚠️ Live-data ei ole saatavilla (CORS-esto tai verkkoyhteysongelma).<br>
      <a href="${seriesUrl}" target="_blank" rel="noopener" style="color:#7c4a00; font-weight:700;">
        Avaa tulokset tulospalvelu.leijonat.fi:ssä ↗
      </a>
    </div>`;
}
