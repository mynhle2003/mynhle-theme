import Swiper from './swiper-12.2.0.min.mjs';
import A11y from './swiper-12.2.0-a11y.min.mjs';
import EffectFade from './swiper-12.2.0-effect-fade.min.mjs';

class MediaSlideshow extends HTMLElement {
  connectedCallback() {
    this.slider = this.querySelector('[data-slideshow-slider]');
    this.paginationButtons = Array.from(this.querySelectorAll('[data-slideshow-slide-index]'));
    this.nextSectionButton = this.querySelector('[data-slideshow-next-section]');
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.autoplayEnabled = this.dataset.autoplay === 'true' && !this.reduceMotion.matches;
    this.pauseOnVideo = this.dataset.pauseOnVideo === 'true';
    this.autoplayDelay = Math.max(3, Number.parseInt(this.dataset.autoplayDelay, 10) || 5) * 1000;
    this.isVisible = !('IntersectionObserver' in window);
    this.progressElapsed = 0;
    this.progressStartedAt = 0;

    this.onClick = this.handleClick.bind(this);
    this.onBlockSelect = this.handleBlockSelect.bind(this);
    this.onVisibilityChange = this.handleVisibilityChange.bind(this);
    this.onMouseEnter = this.pauseAutoplay.bind(this);
    this.onMouseLeave = this.scheduleAutoplay.bind(this);
    this.onFocusIn = this.pauseAutoplay.bind(this);
    this.onFocusOut = this.scheduleAutoplay.bind(this);
    this.onVideoEnded = this.handleVideoEnded.bind(this);
    this.onProgressFrame = this.updateProgress.bind(this);

    this.addEventListener('click', this.onClick);
    this.addEventListener('mouseenter', this.onMouseEnter);
    this.addEventListener('mouseleave', this.onMouseLeave);
    this.addEventListener('focusin', this.onFocusIn);
    this.addEventListener('focusout', this.onFocusOut);
    document.addEventListener('shopify:block:select', this.onBlockSelect);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.initialize();

    if ('IntersectionObserver' in window) {
      this.visibilityObserver = new IntersectionObserver((entries) => {
        this.isVisible = entries.some((entry) => entry.isIntersecting);
        if (this.isVisible) {
          this.playActiveVideo();
          this.scheduleAutoplay();
        } else {
          this.pauseAutoplay();
          this.pauseVideos();
        }
      });
      this.visibilityObserver.observe(this);
    }
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.onClick);
    this.removeEventListener('mouseenter', this.onMouseEnter);
    this.removeEventListener('mouseleave', this.onMouseLeave);
    this.removeEventListener('focusin', this.onFocusIn);
    this.removeEventListener('focusout', this.onFocusOut);
    document.removeEventListener('shopify:block:select', this.onBlockSelect);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.videos?.forEach((video) => video.removeEventListener('ended', this.onVideoEnded));
    this.visibilityObserver?.disconnect();
    window.clearTimeout(this.autoplayTimer);
    window.cancelAnimationFrame(this.progressFrame);
    this.swiper?.destroy(true, true);
    this.swiper = null;
  }

  initialize() {
    if (!this.slider || !this.slider.querySelector('.swiper-slide')) return;

    const slideCount = this.slider.querySelectorAll('.swiper-slide').length;
    this.slideCount = slideCount;
    this.classList.add('slideshow--ready');

    this.swiper = new Swiper(this.slider, {
      modules: [A11y, EffectFade],
      effect: 'fade',
      fadeEffect: {
        crossFade: false,
      },
      slidesPerView: 1,
      speed: this.reduceMotion.matches ? 0 : 500,
      loop: slideCount > 1,
      allowTouchMove: slideCount > 1,
      watchOverflow: true,
      a11y: {
        enabled: true,
        slideRole: 'group',
      },
    });

    this.videos = Array.from(this.querySelectorAll('.slideshow__video'));
    this.videos.forEach((video) => video.addEventListener('ended', this.onVideoEnded));

    this.swiper.on('slideChangeTransitionStart', () => {
      this.pauseAutoplay();
      this.pauseVideos();
      this.resetProgress();
      this.updatePagination();
    });

    this.swiper.on('slideChangeTransitionEnd', () => {
      this.resetInactiveVideos();
      this.playActiveVideo();
      this.scheduleAutoplay();
    });

    this.updatePagination();
    this.playActiveVideo();
    this.scheduleAutoplay();
  }

  getActiveSlide() {
    return this.querySelector('.swiper-slide-active');
  }

  getActiveVideo() {
    const slide = this.getActiveSlide();
    if (!slide) return null;

    const mobile = window.matchMedia('(max-width: 749px)').matches;
    const preferredSelector = mobile
      ? '.slideshow__video.slideshow__media-item--mobile'
      : '.slideshow__video.slideshow__media-item--desktop';
    return slide.querySelector(preferredSelector) || slide.querySelector('.slideshow__video');
  }

  playActiveVideo() {
    const video = this.getActiveVideo();
    if (!video || this.reduceMotion.matches || document.hidden || !this.isVisible) return;
    video.play().catch(() => {});
  }

  pauseVideos() {
    this.videos?.forEach((video) => video.pause());
  }

  resetInactiveVideos() {
    const activeVideo = this.getActiveVideo();
    this.videos?.forEach((video) => {
      if (video === activeVideo) return;
      video.pause();
      try {
        video.currentTime = 0;
      } catch {
      }
    });
  }

  scheduleAutoplay() {
    window.clearTimeout(this.autoplayTimer);
    window.cancelAnimationFrame(this.progressFrame);

    if (!this.autoplayEnabled || this.slideCount < 2 || document.hidden || !this.isVisible || !this.swiper) {
      return;
    }

    const video = this.getActiveVideo();
    if (video && this.pauseOnVideo) {
      this.startProgress();
      if (video.ended) this.goToNextSlide();
      return;
    }

    const remaining = Math.max(0, this.autoplayDelay - this.progressElapsed);
    this.progressStartedAt = performance.now();
    this.startProgress();
    this.autoplayTimer = window.setTimeout(() => this.goToNextSlide(), remaining);
  }

  pauseAutoplay() {
    window.clearTimeout(this.autoplayTimer);
    window.cancelAnimationFrame(this.progressFrame);
    if (this.progressStartedAt && !this.getActiveVideo()) {
      this.progressElapsed = Math.min(
        this.autoplayDelay,
        this.progressElapsed + performance.now() - this.progressStartedAt,
      );
    }
    this.progressStartedAt = 0;
  }

  startProgress() {
    window.cancelAnimationFrame(this.progressFrame);
    this.progressFrame = window.requestAnimationFrame(this.onProgressFrame);
  }

  updateProgress() {
    const video = this.getActiveVideo();
    let ratio = 0;

    if (video && this.pauseOnVideo && Number.isFinite(video.duration) && video.duration > 0) {
      ratio = Math.min(1, video.currentTime / video.duration);
    } else {
      const running = this.progressStartedAt ? performance.now() - this.progressStartedAt : 0;
      ratio = Math.min(1, (this.progressElapsed + running) / this.autoplayDelay);
    }

    this.setProgress(ratio);
    this.progressFrame = window.requestAnimationFrame(this.onProgressFrame);
  }

  setProgress(ratio) {
    const activeIndex = this.swiper?.realIndex || 0;
    this.paginationButtons.forEach((button, index) => {
      const progress = button.querySelector('.slideshow__pagination-progress');
      if (!progress) return;
      progress.style.strokeDashoffset = `${20.42 * (index === activeIndex ? 1 - ratio : 1)}`;
    });
  }

  resetProgress() {
    window.cancelAnimationFrame(this.progressFrame);
    this.progressElapsed = 0;
    this.progressStartedAt = 0;
    this.setProgress(0);
  }

  updatePagination() {
    if (!this.swiper) return;
    const activeIndex = this.swiper.realIndex;
    this.paginationButtons.forEach((button, index) => {
      const isActive = index === activeIndex;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-current', isActive ? 'true' : 'false');
    });
  }

  goToSlide(index, speed) {
    if (!this.swiper || Number.isNaN(index)) return;
    if (this.swiper.params.loop) {
      this.swiper.slideToLoop(index, speed);
    } else {
      this.swiper.slideTo(index, speed);
    }
  }

  goToNextSlide() {
    if (!this.swiper) return;
    if (this.swiper.params.loop) {
      this.swiper.slideNext();
    } else {
      this.swiper.slideTo((this.swiper.realIndex + 1) % this.slideCount);
    }
  }

  handleVideoEnded(event) {
    const activeVideo = this.getActiveVideo();
    if (!this.autoplayEnabled || event.currentTarget !== activeVideo) return;
    this.goToNextSlide();
  }

  handleClick(event) {
    const paginationButton = event.target.closest('[data-slideshow-slide-index]');
    if (paginationButton) {
      const index = Number.parseInt(paginationButton.dataset.slideshowSlideIndex, 10);
      this.goToSlide(index);
      return;
    }

    if (event.target.closest('[data-slideshow-next-section]')) {
      const section = this.closest('.shopify-section');
      section?.nextElementSibling?.scrollIntoView({
        behavior: this.reduceMotion.matches ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  }

  handleBlockSelect(event) {
    if (!this.swiper || event.detail?.sectionId !== this.dataset.sectionId) return;
    const selectedSlide = this.querySelector(`[data-block-id="${CSS.escape(event.detail.blockId)}"]`);
    if (!selectedSlide) return;

    const index = Number.parseInt(selectedSlide.dataset.swiperSlideIndex, 10);
    const fallbackIndex = Array.from(
      this.querySelectorAll('.swiper-slide:not(.swiper-slide-duplicate)'),
    ).indexOf(selectedSlide);
    this.pauseAutoplay();
    this.goToSlide(Number.isNaN(index) ? Math.max(fallbackIndex, 0) : index, 0);
  }

  handleVisibilityChange() {
    if (document.hidden) {
      this.pauseAutoplay();
      this.pauseVideos();
    } else {
      this.playActiveVideo();
      this.scheduleAutoplay();
    }
  }
}

if (!customElements.get('media-slideshow')) {
  customElements.define('media-slideshow', MediaSlideshow);
}
