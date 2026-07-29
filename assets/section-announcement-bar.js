if (!customElements.get('announcement-bar')) {
  class AnnouncementBar extends HTMLElement {
    connectedCallback() {
      this.countdowns = Array.from(this.querySelectorAll('[data-announcement-countdown]'));
      this.onVisibilityChange = this.handleVisibilityChange.bind(this);
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      this.updateCountdowns();
      this.startCountdowns();
    }

    disconnectedCallback() {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      this.stopCountdowns();
    }

    startCountdowns() {
      this.stopCountdowns();
      if (!this.countdowns.length || document.hidden) return;
      this.countdownTimer = window.setInterval(() => this.updateCountdowns(), 1000);
    }

    stopCountdowns() {
      window.clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }

    handleVisibilityChange() {
      if (document.hidden) {
        this.stopCountdowns();
        return;
      }
      this.updateCountdowns();
      this.startCountdowns();
    }

    updateCountdowns() {
      this.countdowns.forEach((countdown) => {
        const output = countdown.querySelector('[data-countdown-output]');
        const endTime = new Date(countdown.dataset.announcementCountdown).getTime();
        if (!output || Number.isNaN(endTime)) return;

        const remaining = Math.max(0, endTime - Date.now());
        const days = Math.floor(remaining / 86400000);
        const hours = Math.floor((remaining % 86400000) / 3600000);
        const minutes = Math.floor((remaining % 3600000) / 60000);
        const seconds = Math.floor((remaining % 60000) / 1000);
        const values = { days, hours, minutes, seconds };

        Object.entries(values).forEach(([unit, value]) => {
          const unitOutput = countdown.querySelector(`[data-countdown-unit="${unit}"]`);
          if (unitOutput) unitOutput.textContent = String(value).padStart(2, '0');
        });

        output.textContent = `${days} days, ${hours} hours, ${minutes} minutes, ${seconds} seconds`;
        output.parentElement?.setAttribute('aria-label', output.textContent);
      });
    }
  }

  customElements.define('announcement-bar', AnnouncementBar);
}
