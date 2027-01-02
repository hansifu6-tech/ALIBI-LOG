import { X, Shield } from 'lucide-react';

interface TermsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function TermsModal({ isOpen, onClose }: TermsModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div 
        className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative w-full max-w-lg max-h-[80vh] bg-white  rounded-3xl shadow-2xl border border-gray-200/50  flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100  shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-50  rounded-xl">
              <Shield size={18} className="text-blue-500" />
            </div>
            <h2 className="text-base font-black text-slate-800  tracking-tight">用户协议与隐私政策</h2>
          </div>
          <button 
            onClick={onClose}
            className="p-2 hover:bg-gray-100  rounded-full text-gray-400 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 text-sm text-slate-600  leading-relaxed space-y-5">
          <h3 className="text-lg font-black text-slate-800  text-center">
            ALIBI LOG 个人项目用户协议与隐私政策
          </h3>
          <p className="text-xs text-gray-400 text-center">最后更新日期：2027年1月2日</p>

          <section className="space-y-2">
            <h4 className="text-sm font-black text-slate-700">1. 特别声明：项目性质</h4>
            <ul className="list-disc pl-5 space-y-1 text-xs">
              <li><strong>非营利性：</strong>ALIBI LOG（以下简称“本站”）是一个由个人开发者出于学术研究、技术交流及兴趣爱好开发的私人技术演示项目。</li>
              <li><strong>无商业化：</strong>本站不包含任何形式的广告推广、付费服务或数据变现逻辑，采用预约/邀请制注册。</li>
              <li><strong>非公众产品：</strong>本站目前仅供开发者自用及特定受众（如朋友、技术同行）进行交互体验，不属于商业用途或面向公众的互联网信息服务产品。</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-black text-slate-700">2. 第三方服务与知识产权说明</h4>
            <ul className="list-disc pl-5 space-y-1 text-xs">
              <li><strong>地图与地理服务：</strong>由<strong>高德地图（AutoNavi）</strong>提供地图底图、地点联想及地理编码服务，其底图、POI 数据及品牌标志的知识产权归北京高德图强科技有限公司及其关联方所有。</li>
              <li><strong>书影音元数据服务：</strong>由 <strong>TMDB（The Movie Database）</strong>、<strong>NeoDB</strong> 及 <strong>Apple iTunes Search API</strong> 提供影视、图书、音乐等条目信息与封面图片，相关作品信息与海报版权归原作者及对应平台所有。</li>
              <li><strong>AI 辅助生成服务：</strong>由 <strong>DeepSeek</strong> 提供书影音信息智能补全及阶段性「总结寄语」文本生成能力。AI 生成内容仅供参考与纪念，不代表本站立场。</li>
              <li><strong>严禁滥用：</strong>用户不得利用本站接口进行非法抓取、逆向工程、恶意刷量或大规模自动化请求，否则由此产生的法律责任与费用损失由用户自行承担。为保障服务可用性，本站对每位用户的 AI 接口调用设有每日频次上限。</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-black text-slate-700">3. 隐私保护、数据存储与流转</h4>
            <ul className="list-disc pl-5 space-y-1 text-xs">
              <li><strong>云端存储与安全：</strong>本站使用 <strong>Supabase</strong> 提供账号认证、数据库存储及图片托管服务，并结合浏览器本地存储（LocalStorage）优化加载体验。所有个人记录、照片、手账装饰、纪念贴纸及私人颁奖台数据均受数据库访问权限控制（RLS）保护，默认仅您本人可见。</li>
              <li><strong>共享空间与共同回忆：</strong>当您主动创建/加入共享空间并将记录分享至该空间时，您所勾选公开的内容（如标签、评分、感想及关联照片）将对同空间内的其他参与者可见。您可随时修改单条记录的可见范围或退出共享。</li>
              <li><strong>地理位置数据：</strong>当您使用“自动定位”功能时，本站会通过浏览器 Geolocation API <strong>请求您的设备定位权限</strong>，获取经纬度并发送至高德地图服务器进行逆地理编码（转换为省/市地名）；若拒绝授权，则回退至基于 IP 的城市级粗略定位。<strong>本站不追踪、不存储您的实时行动轨迹</strong>，仅保存您主动确认记录的地点信息。使用“搜索地点”时，查询关键词将发送至高德服务器以获取联想结果。</li>
              <li><strong>AI 数据处理说明：</strong>仅当您主动点击使用“AI 补全”或“生成总结寄语”功能时，本站才会将对应的检索词或所选时间段内的记录文本摘要发送至 DeepSeek 接口用于生成结果。除上述主动触发的场景外，您的私人感想与记录不会同步给任何其他第三方。</li>
              <li><strong>海报导出：</strong>总结海报均在您的浏览器本地渲染生成，不会上传至额外第三方服务器。</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-black text-slate-700">4. 免责声明</h4>
            <ul className="list-disc pl-5 space-y-1 text-xs">
              <li><strong>信息准确性：</strong>由于第三方地图数据、书影音数据库存在滞后性，且 AI 生成内容可能存在偏差，本站展示的地点坐标、人均价格、作品信息及 AI 文案仅供参考，请勿作为导航、消费或专业决策的唯一依据。</li>
              <li><strong>技术稳定性与数据备份：</strong>作为一个个人实验项目，本站不承诺 7×24 小时的不间断服务。因第三方接口调整、停服、服务器迁移或不可抗力导致的功能异常或数据丢失，本站不承担赔偿责任，建议您定期自行留存重要回忆与照片。</li>
              <li><strong>账号与网络安全：</strong>请妥善保管您的账号密码，并在受信任的网络环境中使用本站。</li>
            </ul>
          </section>
        </div>

        {/* Footer Button */}
        <div className="px-6 py-4 border-t border-gray-100  shrink-0">
          <button
            onClick={onClose}
            className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm transition-all active:scale-[0.98] shadow-lg shadow-blue-500/20"
          >
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
}
