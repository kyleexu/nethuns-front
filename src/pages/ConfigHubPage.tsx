import { useLang, t } from '../i18n'
import { Link } from 'react-router-dom'

export function ConfigHubPage() {
  useLang()
  return (
    <div className="page narrow config-hub-page">
      <div className="config-hub">
        <Link className="config-hub-tile" to="/indicators">
          <span className="config-hub-tile-title">{t('指标')}</span>
          <span className="config-hub-tile-hint">{t('原始指标与组合指标库')}</span>
        </Link>
        <Link className="config-hub-tile" to="/symbols">
          <span className="config-hub-tile-title">{t('标的')}</span>
          <span className="config-hub-tile-hint">{t('交易标的、数据源与 K 线周期')}</span>
        </Link>
        <Link className="config-hub-tile" to="/fees">
          <span className="config-hub-tile-title">{t('手续费')}</span>
          <span className="config-hub-tile-hint">{t('按市场配置回测与仿真手续费')}</span>
        </Link>
      </div>
    </div>
  )
}