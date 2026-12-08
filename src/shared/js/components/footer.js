export function renderFooter() {
  const host = document.getElementById('site-footer');
  if (!host) return;

  const year = new Date().getFullYear();
  host.className = 'site-footer';
  host.innerHTML = `
    <div class="site-footer__anim-bg" aria-hidden="true"></div>
    <div class="container">
      <div class="site-footer__top" data-reveal>
        <div>
          <h2 class="site-footer__headline">
            Safeguarding Philippine birdlife through open science
          </h2>
          <div class="site-footer__ctas">
            <a href="/src/pages/explore/explore.html" class="footer-cta-btn">
              <span>Explore Species</span>
              <span class="footer-cta-btn__chip" aria-hidden="true">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M7 17L17 7M9 7h8v8"/></svg>
              </span>
            </a>
            <a href="/src/pages/ai-chat/ai-chat.html" class="footer-cta-btn">
              <span>Ask Birdie</span>
              <span class="footer-cta-btn__chip" aria-hidden="true">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
              </span>
            </a>
          </div>
        </div>

        <div class="site-footer__columns">
          <nav aria-label="Explore links">
            <p class="site-footer__heading">Explore</p>
            <ul class="site-footer__list">
              <li><a href="/src/pages/home/home.html">Home</a></li>
              <li><a href="/src/pages/explore/explore.html">Explore Birds</a></li>
              <li><a href="/src/pages/quizzes/quizzes.html">Quizzes</a></li>
              <li><a href="/src/pages/ai-chat/ai-chat.html">AI Chat</a></li>
            </ul>
          </nav>

          <nav aria-label="Conservation links">
            <p class="site-footer__heading">Conservation</p>
            <ul class="site-footer__list">
              <li><a href="/src/pages/conservation/conservation.html">Conservation Guide</a></li>
              <li><a href="/src/pages/emergency-contacts/emergency-contacts.html">Emergency Contacts</a></li>
              <li><a href="/src/pages/laws/laws.html">Wildlife Laws</a></li>
              <li><a href="/src/pages/bird-journal/bird-journal.html">Bird Journal</a></li>
            </ul>
          </nav>
        </div>
      </div>

      <div class="site-footer__monogram" data-reveal data-reveal-delay="1">
        <div class="site-footer__wordmark">
          <img
            src="/assets/brand/bantay-ibon-emblem-dark.png"
            alt="Bantay Ibon Philippine wildlife emblem"
            class="site-footer__emblem"
            width="66"
            height="66"
            decoding="async"
          />
          <span>Bantay Ibon</span>
        </div>
        <div class="site-footer__legal-links">
          <a href="/src/pages/help-center/help-center.html?tab=terms">Terms</a>
          <a href="/src/pages/help-center/help-center.html?tab=privacy">Privacy</a>
          <a href="#main-content" class="site-footer__top-link">Back to top &uarr;</a>
        </div>
      </div>

      <div class="site-footer__bottom">
        <span>&copy; ${year} Bantay Ibon. Educational Philippine Avian Biodiversity Guide.</span>
      </div>
    </div>
  `;
}
