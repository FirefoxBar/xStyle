import { useEffect, useRef } from 'react';
import { EditorView } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { MergeView } from '@codemirror/merge';
import Modal from '@douyinfe/semi-ui/lib/es/modal';
import { t, type Comparison } from '@/share/pages/api';
import type { BasicStyle } from '@/share/core/types';

function Diff({ old, next }: Comparison) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = (style: BasicStyle) => ({
      doc:
        old.code === next.code
          ? JSON.stringify({ options: style.advanced.item, sections: style.sections, md5: style.originalMd5 }, null, 2)
          : style.code,
      extensions: [EditorState.readOnly.of(true), EditorView.editable.of(false), EditorView.lineWrapping],
    });
    const view = new MergeView({ parent: container.current!, a: panel(old), b: panel(next) });
    return () => view.destroy();
  }, [old, next]);
  return <div ref={container} style={{ maxBlockSize: '65vh', overflow: 'auto' }} />;
}

export default function Compare({ old, next, decide }: Comparison & { decide: (accept: boolean) => void }) {
  return (
    <Modal
      visible
      title={`${t('compareUpdate')} · ${old.name}`}
      width="95vw"
      onOk={() => decide(true)}
      onCancel={() => decide(false)}
      okText={t('updateOneStyle')}
      closeOnEsc
    >
      <Diff old={old} next={next} />
    </Modal>
  );
}
