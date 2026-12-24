import { Outlet } from 'react-router-dom';
import logoImg from '../../../logo.png';
import { APP_CONFIG } from '../../config/appConfig';
import AuthBranding from './AuthBranding';
import '../../styles/auth.css';

export default function AuthLayout() {
  return (
    <div className="auth-page">
      <AuthBranding />

      <main className="auth-panel">
        <div className="auth-mobile-header">
          <div className="auth-mobile-header__brand">
            <img
              src={logoImg}
              alt={`${APP_CONFIG.name} logo`}
              className="auth-mobile-header__logo"
            />
            <span className="auth-mobile-header__name">{APP_CONFIG.name}</span>
          </div>
          <p className="auth-mobile-header__tagline">
            Learn anywhere. Stay offline. Private by design.
          </p>
        </div>

        <Outlet />
      </main>
    </div>
  );
}
