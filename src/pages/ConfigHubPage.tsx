import { useLang, t } from '../i18n'
import { Link } from 'react-router-dom'

export function ConfigHubPage() {
  useLang()
  return (
    <div className="page narrow config-hub-page">
      <h1>{t('配置管理')}</h1>
      <p className="muted config-hub-lead">{t('选择要管理的配置项')}</p>
      <div className="config-hub">
        <Link className="config-hub-tile" to="/symbols">
          <span className="config-hub-tile-title">{t('标的管理')}</span>
          <span className="config-hub-tile-hint">{t('交易标的、数据源与 K 线周期')}</span>
        </Link>
        <Link className="config-hub-tile" to="/fees">
          <span className="config-hub-tile-title">{t('手续费管理')}</span>
          <span className="config-hub-tile-hint">{t('按市场配置回测与仿真手续费')}</span>
        </Link>
      </div>
    </div>
  )
}