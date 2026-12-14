import {
  useState,
  useContext,
  useRef,
  useEffect,
} from 'react';

import { Link, useNavigate } from 'react-router-dom';

import {
  FiArrowLeft,
  FiArrowRight,
  FiUser,
  FiMail,
  FiLock,
  FiEye,
  FiEyeOff,
  FiShield,
} from 'react-icons/fi';

import { AuthContext } from '../context/AuthContext';
import { api } from '../services/api';
import GoogleAuthButton from '../components/GoogleAuthButton';
import logoSmartCity from '../assets/logo-smartcity-transparente.png';

import styles from './Register.module.css';
import verification from './RegisterVerification.module.css';

const STORAGE_KEY = 'smartcity_pending_registration';

const NAME_PATTERN =
  /^[\p{L}\p{M}]+(?:[ '’-][\p{L}\p{M}]+)*$/u;

const EMAIL_PATTERN =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

const isValidEmail = (email) => {
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return false;
  }

  const [local, domain] = email.split('@');

  return (
    local.length <= 64 &&
    !local.startsWith('.') &&
    !local.endsWith('.') &&
    !local.includes('..') &&
    domain.split('.').every((label) => label.length <= 63)
  );
};

const readPendingRegistration = () => {
  try {
    const saved = JSON.parse(
      sessionStorage.getItem(STORAGE_KEY) || 'null'
    );

    if (
      saved &&
      typeof saved.registrationId === 'string' &&
      typeof saved.email === 'string' &&
      Number.isFinite(saved.startedAt) &&
      Number.isFinite(saved.resendAt) &&
      Date.now() - saved.startedAt < 60 * 60 * 1000
    ) {
      return saved;
    }

    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // El registro puede continuar aunque el navegador
    // no permita utilizar sessionStorage.
  }

  return null;
};

const Register = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [nameError, setNameError] = useState('');
  const [notice, setNotice] = useState('');

  const [pending, setPending] = useState(
    readPendingRegistration
  );

  const [code, setCode] = useState('');
  const [action, setAction] = useState('');
  const [now, setNow] = useState(Date.now());

  const busyRef = useRef(false);
  const nameRef = useRef(null);
  const emailRef = useRef(null);
  const codeRef = useRef(null);

  const { login } = useContext(AuthContext);
  const navigate = useNavigate();

  const busy = action !== '';

  const resendSeconds = pending
    ? Math.max(
        0,
        Math.ceil((pending.resendAt - now) / 1000)
      )
    : 0;

  useEffect(() => {
    if (!pending) return undefined;

    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, [pending]);

  useEffect(() => {
    if (pending) {
      codeRef.current?.focus();
    }
  }, [pending?.registrationId]);

  const savePending = (value) => {
    setPending(value);
    setNow(Date.now());

    try {
      if (value) {
        // No guarda la contraseña ni el código.
        sessionStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(value)
        );
      } else {
        sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // La verificación sigue funcionando sin persistencia.
    }
  };

  const startAction = (value) => {
    if (busyRef.current) return false;

    busyRef.current = true;
    setAction(value);
    setError('');
    setNotice('');

    return true;
  };

  const finishAction = () => {
    busyRef.current = false;
    setAction('');
  };

  const handleNameChange = (event) => {
    const value = event.target.value;

    if (/[^\p{L}\p{M} '’-]/u.test(value)) {
      setNameError(
        'Usa solamente letras, espacios, apóstrofos o guiones.'
      );
      return;
    }

    setName(value);
    setNameError('');
  };

  const handleRegister = async (event) => {
    event.preventDefault();

    if (busyRef.current) return;

    setError('');
    setNotice('');

    const cleanName = name
      .normalize('NFC')
      .trim()
      .replace(/\s+/gu, ' ');

    const cleanEmail = email.trim().toLowerCase();

    if (
      cleanName.length < 2 ||
      cleanName.length > 120 ||
      !NAME_PATTERN.test(cleanName)
    ) {
      setNameError(
        'Ingresa un nombre válido de entre 2 y 120 caracteres.'
      );
      nameRef.current?.focus();
      return;
    }

    setNameError('');

    if (!isValidEmail(cleanEmail)) {
      setError('Ingresa un correo electrónico válido.');
      emailRef.current?.focus();
      return;
    }

    if (password.length < 6) {
      setError(
        'La contraseña debe tener al menos 6 caracteres.'
      );
      return;
    }

    if (new TextEncoder().encode(password).length > 72) {
      setError('La contraseña es demasiado larga.');
      return;
    }

    if (!startAction('register')) return;

    try {
      const data = await api.post('/auth/register', {
        name: cleanName,
        email: cleanEmail,
        password,
      });

      if (
        data.requiresVerification !== true ||
        !data.registrationId
      ) {
        throw new Error(
          'El servidor no devolvió el registro de verificación.'
        );
      }

      const timestamp = Date.now();

      savePending({
        registrationId: data.registrationId,
        email: data.email || cleanEmail,
        startedAt: timestamp,
        resendAt: timestamp + 60 * 1000,
      });

      setPassword('');
      setShowPassword(false);
      setCode('');
      setNotice('Código enviado. Revisa también el correo no deseado.');
    } catch (err) {
      setError(
        err.message || 'No se pudo enviar el código.'
      );
    } finally {
      finishAction();
    }
  };

  const handleVerify = async (event) => {
    event.preventDefault();

    if (busyRef.current || !pending) return;

    if (!/^\d{6}$/.test(code)) {
      setError('Ingresa el código de seis dígitos.');
      codeRef.current?.focus();
      return;
    }

    if (!startAction('verify')) return;

    try {
      const data = await api.post('/auth/verify-email', {
        registrationId: pending.registrationId,
        code,
      });

      if (!data.token) {
        throw new Error(
          'No se pudo iniciar la sesión. Intenta nuevamente.'
        );
      }

      login(data);
      savePending(null);

      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(
        err.message || 'No se pudo verificar el código.'
      );

      codeRef.current?.focus();
    } finally {
      finishAction();
    }
  };

  const handleResend = async () => {
    if (
      !pending ||
      busyRef.current ||
      Math.max(0, pending.resendAt - Date.now()) > 0
    ) {
      return;
    }

    if (!startAction('resend')) return;

    // Evita repetir inmediatamente una solicitud cuyo
    // envío pudo procesarse aunque se interrumpa la conexión.
    savePending({
      ...pending,
      resendAt: Date.now() + 60 * 1000,
    });

    try {
      await api.post('/auth/resend-code', {
        registrationId: pending.registrationId,
      });

      setCode('');
      setNotice(
        'Enviamos un nuevo código. Utiliza el más reciente.'
      );

      codeRef.current?.focus();
    } catch (err) {
      setError(
        err.message || 'No se pudo reenviar el código.'
      );
    } finally {
      finishAction();
    }
  };

  const handleChangeData = () => {
    if (busyRef.current) return;

    setEmail(pending?.email || email);
    savePending(null);
    setCode('');
    setPassword('');
    setError('');
    setNotice('');
  };

  return (
    <div
      className={styles.registerPage}
      data-register-page
    >
      <div className={styles.pageContent}>
        <nav
          className={styles.topbar}
          aria-label="Navegación del registro"
        >
          <Link to="/" className={styles.backLink}>
            <FiArrowLeft aria-hidden="true" />
            Volver al inicio
          </Link>
        </nav>

        <div className={styles.registerLayout}>
          <section
            className={styles.presentation}
            aria-labelledby="register-title"
          >
            <span className={styles.welcomeLabel}>
              TU PRÓXIMO PASO COMIENZA AQUÍ
            </span>

            <h1 id="register-title">
              Nuevas ideas.
              <br />
              <span>Más posibilidades.</span>
            </h1>

            <p className={styles.welcomeText}>
              Fortalece tus conocimientos y sé parte
              de la transformación hacia ciudades más
              inteligentes.
            </p>

            <div className={styles.brandVisual}>
              <img
                src={logoSmartCity}
                alt="SMART CITY CORE"
                className={styles.brandLogo}
                width="210"
                height="210"
              />
            </div>

            <Link
              to="/plataforma"
              className={styles.discoverButton}
            >
              Conocer la plataforma
              <FiArrowRight aria-hidden="true" />
            </Link>
          </section>

          <section
            className={styles.formCard}
            aria-labelledby="create-account-title"
          >
            <header className={styles.formHeader}>
              <span className={styles.formBadge}>
                {pending ? 'UN PASO MÁS' : 'EMPIEZA HOY'}
              </span>

              <h2 id="create-account-title">
                {pending ? 'Confirma tu correo' : 'Crea tu cuenta'}
              </h2>

              <p>
                {pending
                  ? 'Ingresa el código que te enviamos.'
                  : 'Completa tus datos para comenzar.'}
              </p>
            </header>

            {error && (
              <div className={styles.alert} role="alert">
                {error}
              </div>
            )}

            {notice && (
              <div
                className={verification.notice}
                role="status"
              >
                {notice}
              </div>
            )}

            {pending ? (
              <form
                onSubmit={handleVerify}
                aria-busy={busy}
              >
                <div className={verification.emailCard}>
                  <span className={verification.emailIcon}>
                    <FiMail aria-hidden="true" />
                  </span>

                  <div>
                    <span className={verification.emailLabel}>
                      Enviado a
                    </span>

                    <strong>{pending.email}</strong>
                  </div>
                </div>

                <div className={verification.codeGroup}>
                  <label htmlFor="verification-code">
                    Código de verificación
                  </label>

                  <input
                    ref={codeRef}
                    id="verification-code"
                    name="verification-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(event) => {
                      setCode(
                        event.target.value
                          .replace(/\D/g, '')
                          .slice(0, 6)
                      );
                    }}
                    placeholder="000000"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    minLength={6}
                    aria-describedby="verification-help"
                    disabled={busy}
                    required
                  />

                  <p id="verification-help">
                    El código vence en 10 minutos.
                  </p>
                </div>

                <button
                  type="submit"
                  className={styles.submitButton}
                  disabled={busy || code.length !== 6}
                >
                  {action === 'verify' ? (
                    <>
                      <span
                        className={styles.spinner}
                        aria-hidden="true"
                      />
                      Verificando...
                    </>
                  ) : (
                    <>
                      Verificar y entrar
                      <FiArrowRight aria-hidden="true" />
                    </>
                  )}
                </button>

                <div className={verification.actions}>
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={busy || resendSeconds > 0}
                  >
                    {action === 'resend'
                      ? 'Enviando...'
                      : resendSeconds > 0
                        ? `Reenviar en ${resendSeconds} s`
                        : 'Reenviar código'}
                  </button>

                  <button
                    type="button"
                    onClick={handleChangeData}
                    disabled={busy}
                  >
                    Cambiar datos
                  </button>
                </div>

                <p className={verification.securityNote}>
                  <FiShield aria-hidden="true" />
                  No compartas tu código.
                </p>
              </form>
            ) : (
              <form
                onSubmit={handleRegister}
                aria-busy={busy}
              >
                <div className={styles.formGroup}>
                  <label htmlFor="name">
                    Nombres y Apellidos completos
                  </label>

                  <div className={styles.inputContainer}>
                    <FiUser aria-hidden="true" />

                    <input
                      ref={nameRef}
                      id="name"
                      name="name"
                      type="text"
                      placeholder="Escribe tus nombres completos"
                      value={name}
                      onChange={handleNameChange}
                      autoComplete="name"
                      maxLength={120}
                      aria-invalid={Boolean(nameError)}
                      aria-describedby="name-help"
                      disabled={busy}
                      required
                    />
                  </div>

                  <p
                    id="name-help"
                    className={styles.fieldHelp}
                    aria-live="polite"
                  >
                    {nameError ||
                      'Solo letras, espacios, apóstrofos o guiones.'}
                  </p>
                </div>

                <div className={styles.formGroup}>
                  <label htmlFor="email">
                    Correo electrónico
                  </label>

                  <div className={styles.inputContainer}>
                    <FiMail aria-hidden="true" />

                    <input
                      ref={emailRef}
                      id="email"
                      name="email"
                      type="email"
                      placeholder="nombre@correo.com"
                      value={email}
                      onChange={(event) =>
                        setEmail(event.target.value)
                      }
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      maxLength={254}
                      disabled={busy}
                      required
                    />
                  </div>
                </div>

                <div className={styles.formGroup}>
                  <label htmlFor="password">
                    Contraseña
                  </label>

                  <div className={styles.inputContainer}>
                    <FiLock aria-hidden="true" />

                    <input
                      id="password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Crea tu contraseña"
                      value={password}
                      onChange={(event) =>
                        setPassword(event.target.value)
                      }
                      autoComplete="new-password"
                      aria-describedby="password-help"
                      minLength={6}
                      disabled={busy}
                      required
                    />

                    <button
                      type="button"
                      className={styles.passwordToggle}
                      onClick={() =>
                        setShowPassword((current) => !current)
                      }
                      aria-label={
                        showPassword
                          ? 'Ocultar contraseña'
                          : 'Mostrar contraseña'
                      }
                      aria-controls="password"
                      disabled={busy}
                    >
                      {showPassword ? (
                        <FiEyeOff aria-hidden="true" />
                      ) : (
                        <FiEye aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <p
                    id="password-help"
                    className={styles.fieldHelp}
                  >
                    Utiliza al menos 6 caracteres.
                  </p>
                </div>

                <button
                  type="submit"
                  className={styles.submitButton}
                  disabled={busy}
                >
                  {action === 'register' ? (
                    <>
                      <span
                        className={styles.spinner}
                        aria-hidden="true"
                      />
                      Enviando código...
                    </>
                  ) : (
                    <>
                      Crear cuenta
                      <FiArrowRight aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>
            )}
{!pending && (
  <GoogleAuthButton disabled={busy} />
)}
            <div className={styles.loginSection}>
              <p>¿Ya tienes una cuenta?</p>

              <Link
                to="/login"
                className={styles.loginLink}
              >
                Inicia sesión
                <FiArrowRight aria-hidden="true" />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default Register;