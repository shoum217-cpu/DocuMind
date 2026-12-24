import logoImg from '../../../logo.png';
import artworkImg from '../../assets/auth/auth-artwork.png';
import { APP_CONFIG } from '../../config/appConfig';

export default function AuthBranding() {
  return (
    <section className="auth-branding" aria-label="DocuMind overview">
      <div className="auth-branding__top">
        <div className="auth-branding__brand">
          <img
            src={logoImg}
            alt={`${APP_CONFIG.name} logo`}
            className="auth-branding__logo"
          />
          <span className="auth-branding__name">{APP_CONFIG.name}</span>
        </div>
      </div>

      <div className="auth-branding__hero">
        <h1 className="auth-branding__headline">
          <span className="auth-branding__headline-line">Learn anywhere.</span>
          <span className="auth-branding__headline-line auth-branding__headline-accent">
            Stay offline.
          </span>
        </h1>
        <p className="auth-branding__tagline">
          Your personal AI study assistant. Private by design.
        </p>
      </div>

      <div className="auth-branding__artwork-wrap" aria-hidden="true">
        <img
          src={artworkImg}
          alt=""
          className="auth-branding__artwork"
          draggable="false"
        />
      </div>
    </section>
  );
}
