/**
 * 历史题库备份：早期《计算机网络》主题答题挑战（现已由 minigames.js 的图形学实验关卡取代）
 * 每个地标两道题，随机抽取，答对即可获得认证
 */
export const CHALLENGES = {
  topology: [
    {
      q: '要测试本机与另一台设备的网络连通性，应使用哪个命令？',
      options: ['ping', 'telnet', 'ipconfig', 'netstat'], answer: 0,
      explain: 'ping 通过发送 ICMP 回显请求测试连通性，收到应答说明网络畅通。',
    },
    {
      q: '所有节点都连接到一个中心节点（如交换机）的拓扑结构称为？',
      options: ['总线型', '环型', '星型', '网状型'], answer: 2,
      explain: '星型拓扑以中心设备为核心，便于管理与故障排查，是实验室最常见结构。',
    },
  ],
  commands: [
    {
      q: '追踪数据包从源主机到目的主机所经过的路由路径，用哪个命令？',
      options: ['arp -a', 'tracert', 'ipconfig', 'nslookup'], answer: 1,
      explain: 'tracert（Linux 下为 traceroute）逐跳记录路由器响应，用于定位网络瓶颈。',
    },
    {
      q: '查看并修改 IP 地址到 MAC 地址映射表的命令是？',
      options: ['netstat', 'ping', 'arp', 'tracert'], answer: 2,
      explain: 'ARP 协议负责 IP→MAC 解析，arp -a 可查看缓存表，有助于诊断 ARP 欺骗。',
    },
  ],
  vlan: [
    {
      q: 'VLAN（虚拟局域网）最主要的作用是？',
      options: ['增加物理端口数量', '隔离广播域、缩小广播风暴范围', '提升网线传输速率', '替代路由器'], answer: 1,
      explain: '每个 VLAN 是独立广播域，可有效抑制广播风暴并增强安全性与灵活性。',
    },
    {
      q: '要实现不同 VLAN 之间的通信，通常需要在三层交换机上配置？',
      options: ['SVI 交换虚拟接口', 'STP 生成树', 'ARP 表', '默认网关 MAC'], answer: 0,
      explain: 'SVI 为每个 VLAN 提供网关 IP，由三层交换机完成 VLAN 间路由转发。',
    },
  ],
  ip: [
    {
      q: 'IP 地址 192.168.1.10/24 所在子网的网络地址是？',
      options: ['192.168.0.0', '192.168.1.0', '192.168.1.10', '192.168.1.255'], answer: 1,
      explain: '子网掩码 /24 表示前 24 位为网络位，主机位清零得到网络地址 192.168.1.0。',
    },
    {
      q: '层次化网络设计中，负责高速转发数据包、连接汇聚层的是？',
      options: ['接入层', '汇聚层', '核心层', '应用层'], answer: 2,
      explain: '核心层是网络的高速骨干，强调高带宽、低延迟与高可靠性。',
    },
  ],
  routing: [
    {
      q: 'RIP 动态路由协议使用什么作为路由度量值（Metric）？',
      options: ['带宽', '延迟', '跳数', '丢包率'], answer: 2,
      explain: 'RIP 是距离向量协议，以跳数（Hop Count）衡量路径，最大 15 跳。',
    },
    {
      q: '静态路由的主要特点是？',
      options: ['自动学习拓扑变化', '由管理员手工配置，路径可控', '每 30 秒广播更新', '只能用于大型网络'], answer: 1,
      explain: '静态路由由管理员手动配置，无额外协议开销，安全且路径精确可控。',
    },
  ],
  dhcp: [
    {
      q: 'DHCP 客户端获取 IP 地址时，第一步发送的报文是？',
      options: ['DHCP OFFER', 'DHCP ACK', 'DHCP DISCOVER', 'DHCP REQUEST'], answer: 2,
      explain: 'DHCP 四步交互：DISCOVER（发现）→ OFFER（提供）→ REQUEST（选择）→ ACK（确认）。',
    },
    {
      q: '为特定设备始终分配相同 IP 地址，应配置 DHCP 的？',
      options: ['地址池', '静态租约（保留地址）', '默认网关', 'DNS 服务器'], answer: 1,
      explain: '静态租约根据 MAC 地址预留固定 IP，适用于服务器、打印机等特殊设备。',
    },
  ],
  dns: [
    {
      q: 'DNS 服务的核心功能是？',
      options: ['分配 IP 地址', '将域名解析为 IP 地址', '加密网页数据', '管理交换机端口'], answer: 1,
      explain: 'DNS 通过查询域名服务器，把易记的域名转换为计算机可访问的 IP 地址。',
    },
    {
      q: '在同一台 Web 服务器上用不同域名运行多个网站，称为？',
      options: ['基于域名的虚拟主机', '端口复用', '静态路由', '子网划分'], answer: 0,
      explain: '基于域名的虚拟主机通过 Host 头部区分站点，是常用的多站点共存方案。',
    },
  ],
  acl: [
    {
      q: '标准访问控制列表（Standard ACL）依据什么过滤数据包？',
      options: ['源 IP 地址', '目的 IP 地址', '端口号', '协议类型'], answer: 0,
      explain: '标准 ACL 只检查源地址，编号 1-99；扩展 ACL 可检查源/目的、协议、端口等。',
    },
    {
      q: '通配符掩码 0.0.0.255 表示？',
      options: ['前 24 位必须精确匹配，后 8 位任意', '所有位都任意', '前 8 位必须匹配', '最后一个字节必须为 0'], answer: 0,
      explain: '通配符掩码中 0 表示精确匹配，1 表示任意，0.0.0.255 对应 /24 网段。',
    },
  ],
};

export function pickChallenge(id) {
  const pool = CHALLENGES[id];
  if (!pool) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}
