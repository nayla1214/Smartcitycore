import {
  useContext,
  useEffect,
  useState,
} from 'react';

import { FiCalendar } from 'react-icons/fi';

import { AuthContext } from '../context/AuthContext';
import { api } from '../services/api';

import CourseScheduleEditor from '../components/CourseScheduleEditor';

import styles from './AdminCourses.module.css';

const AdminCourseDates = () => {
  const { user } = useContext(AuthContext);

  const [courses, setCourses] = useState([]);
  const [selectedId, setSelectedId] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  const accountKey = user?.id ?? user?._id;

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    setCourses([]);
    setSelectedId('');
    setLoading(true);
    setError('');

    const load = async () => {
      if (user?.role !== 'ADMIN') {
        if (active) setLoading(false);
        return;
      }

      try {
        const data = await api.get('/courses/admin', {
          signal: controller.signal,
          cache: 'no-store',
        });

        if (!Array.isArray(data)) {
          throw new Error(
            'No se recibió una lista válida de cursos.'
          );
        }

        if (!active) return;

        setCourses(data);

        if (data.length > 0) {
          setSelectedId(String(data[0].id));
        }
      } catch (requestError) {
        if (active) {
          setError(
            requestError.message ||
              'No se pudieron consultar los cursos.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [accountKey, user?.role, retry]);

  const selectedCourse = courses.find(
    (course) => String(course.id) === selectedId
  );

  if (user?.role !== 'ADMIN') {
    return (
      <main className={styles.page}>
        <div className={styles.container}>
          <section className={styles.panel}>
            <h1>Acceso restringido</h1>

            <p>
              Esta sección corresponde al administrador tutor.
            </p>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>
              ADMINISTRACIÓN ACADÉMICA
            </span>

            <h1>Fechas del curso</h1>

            <p>
              Establece el inicio y la finalización.
              Puedes modificarlos cuando lo necesites.
            </p>
          </div>
        </header>

        {loading ? (
          <section className={styles.panel} aria-busy="true">
            <p role="status">Consultando cursos…</p>
          </section>
        ) : error ? (
          <section className={styles.panel}>
            <p className={styles.error} role="alert">
              {error}
            </p>

            <button
              type="button"
              className={styles.secondary}
              onClick={() => setRetry((value) => value + 1)}
            >
              Reintentar
            </button>
          </section>
        ) : courses.length === 0 ? (
          <section className={styles.panel}>
            <p className={styles.empty}>
              No hay cursos registrados.
            </p>
          </section>
        ) : (
          <>
            <section className={styles.panel}>
              <div className={styles.form}>
                <label htmlFor="schedule-course">
                  Selecciona el curso

                  <select
                    id="schedule-course"
                    className={styles.courseSelect}
                    value={selectedId}
                    onChange={(event) =>
                      setSelectedId(event.target.value)
                    }
                  >
                    {courses.map((course) => (
                      <option
                        key={course.id}
                        value={String(course.id)}
                      >
                        {course.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>

            {selectedCourse && (
              <section className={styles.panel}>
                <div className={styles.courseIcon}>
                  <FiCalendar aria-hidden="true" />
                </div>

                <h2>{selectedCourse.name}</h2>

                <CourseScheduleEditor
                  key={selectedCourse.id}
                  courseId={selectedCourse.id}
                />
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
};

export default AdminCourseDates;