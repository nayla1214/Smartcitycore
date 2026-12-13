import { useParams } from 'react-router-dom';
import ComplementaryVideos from './ComplementaryVideos';

export default function TopicComplementaryVideos() {
  const { moduleId, topicNumber } = useParams();

  if (!moduleId || !topicNumber) {
    return null;
  }

  return (
    <div style={{ marginTop: '24px' }}>
      <ComplementaryVideos
        key={`${moduleId}-${topicNumber}`}
        moduleId={moduleId}
        topicNumber={topicNumber}
      />
    </div>
  );
}