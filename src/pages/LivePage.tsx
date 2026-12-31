import { useLang, t } from '../i18n'
import { EmptyState } from '../components/ui'

export function LivePage() {
  useLang()

  return (
    <div className="page full">
      <div className="page-head">
        <h1>{t('实盘')}</h1>
      </div>
      <EmptyState>{t('实盘功能暂未开放')}</EmptyState>
    </div>
  )
}
