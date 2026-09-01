import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import axios from 'axios';
import Cookies from 'js-cookie';
import {
  PlusIcon, 
  PencilIcon, 
  TrashIcon, 
  ArrowRightOnRectangleIcon,
  HomeIcon,
  UsersIcon,
  ChartBarIcon,
  Cog6ToothIcon,
  EyeIcon,
  EyeSlashIcon,
  MapPinIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ClockIcon,
  ArrowPathIcon,
  FunnelIcon,
  XCircleIcon,
  QuestionMarkCircleIcon,
  SignalIcon,
  XMarkIcon,
  ArrowDownTrayIcon
} from '@heroicons/react/24/outline';
import MapPicker from '../components/MapPicker';

const getApiPayload = (response) => {
  const payload = response?.data;
  if (typeof payload?.data === 'string') {
    return JSON.parse(payload.data);
  }
  return payload;
};

const getApiData = (response) => {
  const payload = getApiPayload(response);
  return payload?.data ?? payload;
};

const getStoredToken = () => Cookies.get('token') || localStorage.getItem('token');

const getApiErrorMessage = (error) => {
  const data = error.response?.data;
  const validationError = data?.validationErrors?.[0]?.errors?.[0]?.message;
  return validationError || data?.message || error.message || 'Erro inesperado';
};

const STATUS_REFRESH_INTERVAL_MS = 30000;

const EMPTY_ANALYTICS_DATA = {
  overview: null,
  ranking: { by_incidents: [], by_downtime_min: [] },
  timeseries: { granularity: 'day', points: [] }
};

const formatDateInputValue = (date) => {
  const timezoneOffset = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - timezoneOffset).toISOString().split('T')[0];
};

const getDefaultCustomRange = () => {
  const to = new Date();
  const from = new Date(to.getTime() - 7 * 24 * 60 * 60 * 1000);

  return {
    from: formatDateInputValue(from),
    to: formatDateInputValue(to)
  };
};

const getAnalyticsRange = (period, customRange) => {
  const now = new Date();
  let from;
  let to = now;

  if (period === 'custom') {
    from = new Date(`${customRange.from}T00:00:00`);
    const requestedTo = new Date(`${customRange.to}T23:59:59.999`);

    if (Number.isNaN(from.getTime()) || Number.isNaN(requestedTo.getTime())) {
      throw new Error('Informe as datas inicial e final do período personalizado.');
    }

    to = requestedTo > now ? now : requestedTo;
  } else {
    const periodInMilliseconds = {
      '24h': 24 * 60 * 60 * 1000,
      '7d': 7 * 24 * 60 * 60 * 1000,
      '30d': 30 * 24 * 60 * 60 * 1000
    }[period] || 7 * 24 * 60 * 60 * 1000;

    from = new Date(now.getTime() - periodInMilliseconds);
  }

  if (from >= to) {
    throw new Error('A data inicial deve ser anterior à data final.');
  }

  const durationInDays = (to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000);
  let granularity = 'month';

  if (durationInDays <= 2) {
    granularity = 'hour';
  } else if (durationInDays <= 45) {
    granularity = 'day';
  } else if (durationInDays <= 180) {
    granularity = 'week';
  }

  return { from, to, granularity };
};

const buildAnalyticsRequest = (filters) => {
  const { from, to, granularity } = getAnalyticsRange(
    filters.period,
    filters.customRange
  );
  const query = new URLSearchParams({
    from: from.toISOString(),
    to: to.toISOString()
  });

  if (filters.neighborhoodId) {
    query.set('neighborhoodId', filters.neighborhoodId);
  }

  if (filters.status) {
    query.set('status', filters.status);
  }

  return { query: query.toString(), granularity };
};

const formatDuration = (minutes = 0) => {
  const roundedMinutes = Math.max(0, Math.round(Number(minutes) || 0));

  if (roundedMinutes < 60) {
    return `${roundedMinutes} min`;
  }

  const days = Math.floor(roundedMinutes / 1440);
  const hours = Math.floor((roundedMinutes % 1440) / 60);
  const remainingMinutes = roundedMinutes % 60;

  if (days > 0) {
    return `${days}d ${hours}h`;
  }

  return `${hours}h ${remainingMinutes}min`;
};

const formatTimeseriesLabel = (dateValue, granularity) => {
  const date = new Date(dateValue);

  if (granularity === 'hour') {
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  if (granularity === 'month') {
    return date.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
  }

  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
};

function AnalyticsMetricCard({ icon: Icon, iconClass, label, value, description }) {
  return (
    <div className="min-h-[112px] rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-md bg-gray-50">
          <Icon className={`h-5 w-5 ${iconClass}`} />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-600">{label}</p>
          <p className="mt-1 text-2xl font-semibold text-gray-900">{value}</p>
          {description && (
            <p className="mt-1 text-xs leading-5 text-gray-500">{description}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [neighborhoods, setNeighborhoods] = useState([]);
  const [users, setUsers] = useState([]);
  const [analyticsData, setAnalyticsData] = useState(EMPTY_ANALYTICS_DATA);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsExporting, setAnalyticsExporting] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');
  const [analyticsPeriod, setAnalyticsPeriod] = useState('7d');
  const [analyticsNeighborhoodId, setAnalyticsNeighborhoodId] = useState('');
  const [analyticsStatus, setAnalyticsStatus] = useState('');
  const [analyticsCustomRange, setAnalyticsCustomRange] = useState(getDefaultCustomRange);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('neighborhoods');
  const [showModal, setShowModal] = useState(false);
  const [showUserModal, setShowUserModal] = useState(false);
  const [showCoordsModal, setShowCoordsModal] = useState(false);
  const [editingNeighborhood, setEditingNeighborhood] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [editingCoords, setEditingCoords] = useState(null);
  const [savingCoords, setSavingCoords] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(20);
  const [searchTerm, setSearchTerm] = useState('');
  const isMountedRef = useRef(false);
  const isFetchingNeighborhoodsRef = useRef(false);
  const neighborhoodsRequestIdRef = useRef(0);
  const [formData, setFormData] = useState({
    bairro: '',
    status: 'sem_informacao'
  });
  const [userFormData, setUserFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'operator'
  });
  const router = useRouter();
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
  const canOperateSystem = ['admin', 'operator'].includes(user?.role);
  const canEditCoordinates = canOperateSystem;
  const canManageNeighborhoods = canOperateSystem;
  const canViewAnalytics = canOperateSystem;
  const canViewUsers = canOperateSystem;
  const canManageUsers = user?.role === 'admin';

  // Filtrar e paginar bairros
  const filteredNeighborhoods = neighborhoods.filter(neighborhood =>
    neighborhood.bairro.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPages = Math.ceil(filteredNeighborhoods.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentNeighborhoods = filteredNeighborhoods.slice(startIndex, endIndex);

  const handlePageChange = (page) => {
    setCurrentPage(page);
  };

  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1); // Reset to first page when searching
  };

  useEffect(() => {
    isMountedRef.current = true;
    checkAuth();
    fetchNeighborhoods();

    const refreshVisiblePage = () => {
      if (document.visibilityState === 'visible') {
        fetchNeighborhoods();
      }
    };

    const intervalId = window.setInterval(refreshVisiblePage, STATUS_REFRESH_INTERVAL_MS);
    document.addEventListener('visibilitychange', refreshVisiblePage);

    return () => {
      isMountedRef.current = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', refreshVisiblePage);
    };
  }, []);

  useEffect(() => {
    if (canViewUsers) {
      fetchUsers();
    }

    if (canViewAnalytics) {
      fetchAnalyticsData(); // Carregar dados de analytics inicialmente
    }
  }, [user, canViewUsers, canViewAnalytics]);

  // Carregar dados de análise quando a aba analytics for ativada
  useEffect(() => {
    if (activeTab === 'analytics' && canViewAnalytics) {
      fetchAnalyticsData();
    }
  }, [activeTab, canViewAnalytics]);

  useEffect(() => {
    const isCurrentTabAllowed =
      activeTab === 'neighborhoods' ||
      (activeTab === 'users' && canViewUsers) ||
      (activeTab === 'analytics' && canViewAnalytics);

    if (!isCurrentTabAllowed) {
      setActiveTab('neighborhoods');
    }
  }, [activeTab, canViewUsers, canViewAnalytics]);

  const checkAuth = async () => {
    try {
      const token = Cookies.get('token');
      if (!token) {
        router.push('/login');
        return;
      }

      const response = await axios.get(`${apiUrl}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setUser(getApiData(response));
    } catch (error) {
      console.error('Erro na autenticação:', error);
      Cookies.remove('token');
      localStorage.clear();
      router.push('/login');
    }
  };

  const fetchNeighborhoods = async ({ resetPage = false, force = false } = {}) => {
    if (isFetchingNeighborhoodsRef.current && !force) {
      return;
    }

    const requestId = neighborhoodsRequestIdRef.current + 1;
    neighborhoodsRequestIdRef.current = requestId;
    isFetchingNeighborhoodsRef.current = true;

    try {
      const response = await axios.get(`${apiUrl}/status?limit=1000&sortBy=updatedAt&sort=desc`);
      
      const payload = getApiPayload(response);
      const neighborhoods = Array.isArray(payload?.data) ? payload.data : [];
      
      if (isMountedRef.current && requestId === neighborhoodsRequestIdRef.current) {
        setNeighborhoods(Array.isArray(neighborhoods) ? neighborhoods : []);

        if (resetPage) {
          setCurrentPage(1);
        }
      }
    } catch (error) {
      console.error('Erro ao buscar bairros:', error);
    } finally {
      if (requestId === neighborhoodsRequestIdRef.current) {
        isFetchingNeighborhoodsRef.current = false;
      }

      if (isMountedRef.current && requestId === neighborhoodsRequestIdRef.current) {
        setLoading(false);
      }
    }
  };

  const fetchUsers = async () => {
    try {
      const token = Cookies.get('token');
      const response = await axios.get(`${apiUrl}/users`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      console.log('Resposta da API de usuários:', response.data);
      
      // Parse the nested JSON data from /api/users
      const usersData = getApiData(response);
      setUsers(Array.isArray(usersData) ? usersData : []);
    } catch (error) {
      console.error('Erro ao buscar usuários:', error);
      setUsers([]);
    }
  };

  const fetchAnalyticsData = async (overrides = {}) => {
    const filters = {
      period: overrides.period ?? analyticsPeriod,
      neighborhoodId: overrides.neighborhoodId ?? analyticsNeighborhoodId,
      status: overrides.status ?? analyticsStatus,
      customRange: overrides.customRange ?? analyticsCustomRange
    };

    setAnalyticsLoading(true);
    setAnalyticsError('');

    try {
      const token = getStoredToken();
      const { query, granularity } = buildAnalyticsRequest(filters);
      const authConfig = {
        headers: { Authorization: `Bearer ${token}` }
      };

      const [overviewRes, rankingRes, timeseriesRes] = await Promise.all([
        axios.get(`${apiUrl}/analytics/overview?${query}`, authConfig),
        axios.get(`${apiUrl}/analytics/ranking?${query}`, authConfig),
        axios.get(
          `${apiUrl}/analytics/timeseries/incidents?${query}&granularity=${granularity}`,
          authConfig
        )
      ]);

      const overviewData = getApiData(overviewRes);
      const rankingData = getApiData(rankingRes);
      const timeseriesData = getApiData(timeseriesRes);

      setAnalyticsData({
        overview: overviewData,
        ranking: rankingData,
        timeseries: timeseriesData
      });
    } catch (error) {
      console.error('Erro ao buscar dados de análise:', error);
      setAnalyticsError(getApiErrorMessage(error));
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const handleExcelExport = async () => {
    const filters = {
      period: analyticsPeriod,
      neighborhoodId: analyticsNeighborhoodId,
      status: analyticsStatus,
      customRange: analyticsCustomRange
    };

    setAnalyticsExporting(true);
    setAnalyticsError('');

    try {
      const token = getStoredToken();
      const { query } = buildAnalyticsRequest(filters);
      const response = await axios.get(
        `${apiUrl}/analytics/reports/administrative.xlsx?${query}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          responseType: 'blob'
        }
      );
      const file = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const downloadUrl = window.URL.createObjectURL(file);
      const link = document.createElement('a');

      link.href = downloadUrl;
      link.download = `relatorio-administrativo-${formatDateInputValue(new Date())}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      console.error('Erro ao gerar relatório administrativo em Excel:', error);
      setAnalyticsError('Não foi possível gerar o relatório Excel com os filtros selecionados.');
    } finally {
      setAnalyticsExporting(false);
    }
  };

  const handlePeriodChange = (newPeriod) => {
    setAnalyticsPeriod(newPeriod);

    if (newPeriod !== 'custom') {
      fetchAnalyticsData({ period: newPeriod });
    }
  };

  const handleAnalyticsNeighborhoodChange = (event) => {
    const neighborhoodId = event.target.value;
    setAnalyticsNeighborhoodId(neighborhoodId);
    fetchAnalyticsData({ neighborhoodId });
  };

  const handleAnalyticsStatusChange = (event) => {
    const status = event.target.value;
    setAnalyticsStatus(status);
    fetchAnalyticsData({ status });
  };

  const handleCustomPeriodApply = () => {
    fetchAnalyticsData({ period: 'custom', customRange: analyticsCustomRange });
  };

  const handleClearAnalyticsFilters = () => {
    const defaultCustomRange = getDefaultCustomRange();
    setAnalyticsPeriod('7d');
    setAnalyticsNeighborhoodId('');
    setAnalyticsStatus('');
    setAnalyticsCustomRange(defaultCustomRange);
    fetchAnalyticsData({
      period: '7d',
      neighborhoodId: '',
      status: '',
      customRange: defaultCustomRange
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const token = Cookies.get('token');
      
      if (editingNeighborhood) {
        await axios.put(`${apiUrl}/status/${editingNeighborhood.id}`, formData, {
          headers: { Authorization: `Bearer ${token}` }
        });
      } else {
        await axios.post(`${apiUrl}/status`, formData, {
          headers: { Authorization: `Bearer ${token}` }
        });
      }
      
      setShowModal(false);
      setEditingNeighborhood(null);
      setFormData({ bairro: '', status: 'sem_informacao' });
      await fetchNeighborhoods({ resetPage: true, force: true });
    } catch (error) {
      console.error('Erro ao salvar:', error);
      alert('Erro ao salvar dados');
    }
  };

  const handleUserSubmit = async (e) => {
    e.preventDefault();
    try {
      const token = Cookies.get('token');
      
      if (editingUser) {
        const updateData = { ...userFormData };
        if (!updateData.password) {
          delete updateData.password;
        }
        await axios.put(`${apiUrl}/users/${editingUser.id}`, updateData, {
          headers: { Authorization: `Bearer ${token}` }
        });
      } else {
        await axios.post(`${apiUrl}/users`, userFormData, {
          headers: { Authorization: `Bearer ${token}` }
        });
      }
      
      setShowUserModal(false);
      setEditingUser(null);
      setUserFormData({ name: '', email: '', password: '', role: 'operator' });
      setShowPassword(false);
      fetchUsers();
    } catch (error) {
      console.error('Erro ao salvar usuário:', error);
      alert('Erro ao salvar usuário');
    }
  };

  const handleEdit = (neighborhood) => {
    setEditingNeighborhood(neighborhood);
    setFormData({
      bairro: neighborhood.bairro,
      status: neighborhood.status
    });
    setShowModal(true);
  };

  // Função para editar coordenadas
  const handleEditCoords = (neighborhood) => {
    if (!canEditCoordinates) {
      alert('Apenas administradores e operadores podem atualizar coordenadas.');
      return;
    }

    setEditingCoords(neighborhood);
    setShowCoordsModal(true);
  };

  // Função para atualizar coordenadas
  const handleUpdateCoords = async (latitude, longitude) => {
    if (!editingCoords || savingCoords) return;

    if (!canEditCoordinates) {
      alert('Apenas administradores e operadores podem atualizar coordenadas.');
      return;
    }

    try {
      setSavingCoords(true);
      const token = getStoredToken();

      if (!token) {
        throw new Error('Sessao expirada. Faca login novamente.');
      }
      await axios.put(
        `${apiUrl}/status/${editingCoords.id}/coords`,
        { latitude, longitude },
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        }
      );
      
      // Atualizar a lista de bairros
      await fetchNeighborhoods({ resetPage: true, force: true });
      
      // Fechar modal
      setShowCoordsModal(false);
      setEditingCoords(null);
      
      alert('Coordenadas atualizadas com sucesso!');
    } catch (error) {
      console.error('Erro ao atualizar coordenadas:', error);
      alert('Erro ao atualizar coordenadas: ' + getApiErrorMessage(error));
    } finally {
      setSavingCoords(false);
    }
  };

  const handleUserEdit = (user) => {
    setEditingUser(user);
    setUserFormData({
      name: user.nome || user.name || '',
      email: user.email,
      password: '',
      role: user.role
    });
    setShowUserModal(true);
  };

  const handleDelete = async (id) => {
    if (confirm('Tem certeza que deseja excluir este bairro?')) {
      try {
        const token = Cookies.get('token');
        await axios.delete(`${apiUrl}/status/${id}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        await fetchNeighborhoods({ force: true });
      } catch (error) {
        console.error('Erro ao excluir:', error);
        alert('Erro ao excluir bairro');
      }
    }
  };

  const handleUserDelete = async (id) => {
    try {
      const token = Cookies.get('token');
      await axios.delete(`${apiUrl}/users/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      // Atualizar estado local imediatamente
      const updatedUsers = users.filter(user => user.id !== id);
      setUsers(updatedUsers);
      
      alert('Usuário excluído com sucesso!');
    } catch (error) {
      console.error('Erro ao excluir usuário:', error);
      alert('Erro ao excluir usuário: ' + (error.response?.data?.message || error.message));
    }
  };

  const handleLogout = () => {
    Cookies.remove('token');
    router.push('/login');
  };

  const getStatusBadge = (status) => {
    const statusMap = {
      'normal': { color: 'bg-blue-100 text-blue-800', text: 'Normal' },
      'intermitente': { color: 'bg-orange-100 text-orange-800', text: 'Intermitente' },
      'falta': { color: 'bg-red-100 text-red-800', text: 'Sem Água' },
      'sem_informacao': { color: 'bg-gray-100 text-gray-800', text: 'Sem Informação' }
    };
    
    const statusInfo = statusMap[status] || { color: 'bg-gray-100 text-gray-800', text: 'Desconhecido' };
    
    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusInfo.color}`}>
        {statusInfo.text}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Carregando...</p>
        </div>
      </div>
    );
  }

  const analyticsOverview = analyticsData.overview;
  const timeseriesPoints = analyticsData.timeseries?.points || [];
  const maxTimeseriesCount = Math.max(
    1,
    ...timeseriesPoints.map((point) => Number(point.count) || 0)
  );
  const timeseriesLabelStep = Math.max(1, Math.ceil(timeseriesPoints.length / 12));
  const hasTimeseriesIncidents = timeseriesPoints.some((point) => point.count > 0);
  const analyticsPeriodDescription = analyticsOverview?.period
    ? `${new Date(analyticsOverview.period.from).toLocaleString('pt-BR')} até ${new Date(analyticsOverview.period.to).toLocaleString('pt-BR')}`
    : '';

  return (
    <div>
      <Head>
        <title>Dashboard - Monitor Água</title>
      </Head>
      <div className="min-h-screen bg-gray-50">
        <div className="bg-white shadow">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between items-center py-6">
              <div className="flex items-center">
                <HomeIcon className="h-8 w-8 text-blue-600 mr-3" />
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
                  <p className="text-sm text-gray-600">Olá, {user?.nome || user?.name}</p>
                </div>
              </div>
              
              <div className="flex items-center space-x-4">
                <a 
                  href="/" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                >
                  Ver Mapa Público
                </a>
                <button
                  onClick={handleLogout}
                  className="flex items-center text-gray-600 hover:text-gray-800"
                >
                  <ArrowRightOnRectangleIcon className="h-5 w-5 mr-1" />
                  Sair
                </button>
              </div>
            </div>
            
            <div className="border-b border-gray-200">
              <nav className="-mb-px flex space-x-8">
                <button
                  onClick={() => setActiveTab('neighborhoods')}
                  className={`py-2 px-1 border-b-2 font-medium text-sm ${
                    activeTab === 'neighborhoods'
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <HomeIcon className="h-5 w-5 inline mr-2" />
                  {canManageNeighborhoods ? 'Gerenciar Bairros' : 'Bairros'}
                </button>
                
                {canViewUsers && (
                  <button
                    onClick={() => setActiveTab('users')}
                    className={`py-2 px-1 border-b-2 font-medium text-sm ${
                      activeTab === 'users'
                        ? 'border-blue-500 text-blue-600'
                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }`}
                  >
                    <UsersIcon className="h-5 w-5 inline mr-2" />
                    {canManageUsers ? 'Gerenciar Usuários' : 'Usuários'}
                  </button>
                )}

                {canViewAnalytics && (
                  <button
                    onClick={() => setActiveTab('analytics')}
                    className={`py-2 px-1 border-b-2 font-medium text-sm ${
                      activeTab === 'analytics'
                        ? 'border-blue-500 text-blue-600'
                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }`}
                  >
                    <ChartBarIcon className="h-5 w-5 inline mr-2" />
                    Análises
                  </button>
                )}
              </nav>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
          {activeTab === 'neighborhoods' && (
            <div className="px-4 py-6 sm:px-0">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-lg font-medium text-gray-900">Status dos Bairros</h2>
                {canManageNeighborhoods && (
                  <button
                    onClick={() => {
                      setEditingNeighborhood(null);
                      setFormData({ bairro: '', status: 'sem_informacao' });
                      setShowModal(true);
                    }}
                    className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
                  >
                    <PlusIcon className="h-4 w-4 mr-2" />
                    Adicionar Bairro
                  </button>
                )}
              </div>

              {/* Search and Info */}
              <div className="mb-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex-1 max-w-md">
                    <input
                      type="text"
                      placeholder="Buscar bairro..."
                      value={searchTerm}
                      onChange={handleSearchChange}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div className="text-sm text-gray-600">
                    Mostrando {startIndex + 1}-{Math.min(endIndex, filteredNeighborhoods.length)} de {filteredNeighborhoods.length} bairros
                  </div>
                </div>
              </div>

              <div className="bg-white shadow overflow-hidden sm:rounded-md">
                <ul className="divide-y divide-gray-200">
                  {loading && (
                    <li className="px-6 py-4 text-center text-gray-500">
                      Carregando bairros...
                    </li>
                  )}
                  {!loading && filteredNeighborhoods.length === 0 && (
                    <li className="px-6 py-4 text-center text-gray-500">
                      {searchTerm ? 'Nenhum bairro encontrado' : 'Nenhum bairro cadastrado'}
                    </li>
                  )}
                  {!loading && currentNeighborhoods.length > 0 && currentNeighborhoods.map((neighborhood) => (
                    <li key={neighborhood.id} className="px-6 py-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center">
                          <div className="flex-shrink-0">
                            {getStatusBadge(neighborhood.status)}
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-gray-900">
                              {neighborhood.bairro}
                            </div>
                            <div className="text-sm text-gray-500">
                              Atualizado em: {new Date(neighborhood.updatedAt).toLocaleString('pt-BR')}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          {canManageNeighborhoods && (
                            <button
                              onClick={() => handleEdit(neighborhood)}
                              className="text-blue-600 hover:text-blue-900"
                              title="Editar bairro"
                            >
                              <PencilIcon className="h-4 w-4" />
                            </button>
                          )}
                          {canEditCoordinates && (
                            <button
                              onClick={() => handleEditCoords(neighborhood)}
                              className="text-green-600 hover:text-green-900"
                              title="Editar coordenadas"
                            >
                              <MapPinIcon className="h-4 w-4" />
                            </button>
                          )}
                          {canManageNeighborhoods && (
                            <button
                              onClick={() => handleDelete(neighborhood.id)}
                              className="text-red-600 hover:text-red-900"
                              title="Excluir bairro"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="mt-6 flex items-center justify-between">
                  <div className="flex-1 flex justify-between sm:hidden">
                    <button
                      onClick={() => handlePageChange(currentPage - 1)}
                      disabled={currentPage === 1}
                      className="relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Anterior
                    </button>
                    <button
                      onClick={() => handlePageChange(currentPage + 1)}
                      disabled={currentPage === totalPages}
                      className="ml-3 relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Próximo
                    </button>
                  </div>
                  <div className="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm text-gray-700">
                        Página <span className="font-medium">{currentPage}</span> de{' '}
                        <span className="font-medium">{totalPages}</span>
                      </p>
                    </div>
                    <div>
                      <nav className="relative z-0 inline-flex rounded-md shadow-sm -space-x-px" aria-label="Pagination">
                        <button
                          onClick={() => handlePageChange(currentPage - 1)}
                          disabled={currentPage === 1}
                          className="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <span className="sr-only">Anterior</span>
                          ←
                        </button>
                        {[...Array(totalPages)].map((_, index) => {
                          const page = index + 1;
                          const isCurrentPage = page === currentPage;
                          const showPage = page === 1 || page === totalPages || (page >= currentPage - 2 && page <= currentPage + 2);
                          
                          if (!showPage) {
                            if (page === currentPage - 3 || page === currentPage + 3) {
                              return (
                                <span key={page} className="relative inline-flex items-center px-4 py-2 border border-gray-300 bg-white text-sm font-medium text-gray-700">
                                  ...
                                </span>
                              );
                            }
                            return null;
                          }
                          
                          return (
                            <button
                              key={page}
                              onClick={() => handlePageChange(page)}
                              className={`relative inline-flex items-center px-4 py-2 border text-sm font-medium ${
                                isCurrentPage
                                  ? 'z-10 bg-blue-50 border-blue-500 text-blue-600'
                                  : 'bg-white border-gray-300 text-gray-500 hover:bg-gray-50'
                              }`}
                            >
                              {page}
                            </button>
                          );
                        })}
                        <button
                          onClick={() => handlePageChange(currentPage + 1)}
                          disabled={currentPage === totalPages}
                          className="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <span className="sr-only">Próximo</span>
                          →
                        </button>
                      </nav>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'users' && canViewUsers && (
            <div className="px-4 py-6 sm:px-0">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-lg font-medium text-gray-900">
                  {canManageUsers ? 'Gerenciar Usuários' : 'Usuários do Sistema'}
                </h2>
                {canManageUsers && (
                  <button
                     onClick={() => {
                       setEditingUser(null);
                       setUserFormData({ name: '', email: '', password: '', role: 'user' });
                       setShowUserModal(true);
                     }}
                     className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
                   >
                     <PlusIcon className="h-4 w-4 mr-2" />
                     Adicionar Usuário
                   </button>
                )}
              </div>

              <div className="bg-white shadow overflow-hidden sm:rounded-md">
                <ul className="divide-y divide-gray-200">
                  {users.map((user) => (
                    <li key={user.id} className="px-6 py-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center">
                          <div className="flex-shrink-0">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              user.role === 'admin' ? 'bg-purple-100 text-purple-800' :
                              user.role === 'operator' ? 'bg-blue-100 text-blue-800' :
                              'bg-gray-100 text-gray-800'
                            }`}>
                              {user.role === 'admin' ? 'Administrador' :
                               user.role === 'operator' ? 'Operador' :
                               'Usuário'}
                            </span>
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-gray-900">
                              {user.nome || user.name}
                            </div>
                            <div className="text-sm text-gray-500">
                              {user.email}
                            </div>
                          </div>
                        </div>
                        {canManageUsers && (
                          <div className="flex items-center space-x-2">
                            <button
                              onClick={() => handleUserEdit(user)}
                              className="text-blue-600 hover:text-blue-900 p-1"
                              title="Editar usuário"
                            >
                              <PencilIcon className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => {
                                if (window.confirm(`Tem certeza que deseja deletar o usuário ${user.nome || user.name}?`)) {
                                  handleUserDelete(user.id);
                                }
                              }}
                              className="bg-red-500 hover:bg-red-700 text-white px-2 py-1 rounded text-xs font-medium"
                              title="Deletar usuário"
                            >
                              Deletar
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {activeTab === 'analytics' && canViewAnalytics && (
            <div className="px-4 py-6 sm:px-0">
              <div className="space-y-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-2xl font-bold text-gray-900">Análises</h2>
                    {analyticsPeriodDescription && (
                      <p className="mt-1 text-sm text-gray-500">{analyticsPeriodDescription}</p>
                    )}
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={handleExcelExport}
                      disabled={analyticsExporting}
                      className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md border border-green-700 bg-green-700 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-green-800 focus:outline-none focus:ring-2 focus:ring-green-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      title="Gerar relatório administrativo em Excel"
                    >
                      <ArrowDownTrayIcon className="h-4 w-4" />
                      {analyticsExporting ? 'Gerando Excel...' : 'Relatório Excel'}
                    </button>
                    <button
                      type="button"
                      onClick={() => fetchAnalyticsData()}
                      disabled={analyticsLoading}
                      className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      title="Atualizar análises"
                    >
                      <ArrowPathIcon className={`h-4 w-4 ${analyticsLoading ? 'animate-spin' : ''}`} />
                      Atualizar
                    </button>
                  </div>
                </div>

                <section className="border-y border-gray-200 bg-gray-50 px-4 py-4">
                  <div className="space-y-4">
                    <div>
                      <span className="mb-2 block text-sm font-medium text-gray-700">Período</span>
                      <div className="inline-flex max-w-full overflow-x-auto rounded-md border border-gray-300 bg-white p-1">
                        {[
                          { value: '24h', label: '24 horas' },
                          { value: '7d', label: '7 dias' },
                          { value: '30d', label: '30 dias' },
                          { value: 'custom', label: 'Personalizado' }
                        ].map((period) => (
                          <button
                            type="button"
                            key={period.value}
                            onClick={() => handlePeriodChange(period.value)}
                            className={`min-h-[36px] whitespace-nowrap rounded px-3 py-1.5 text-sm font-medium ${
                              analyticsPeriod === period.value
                                ? 'bg-gray-900 text-white'
                                : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                            }`}
                          >
                            {period.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <label htmlFor="analytics-neighborhood" className="mb-1 block text-sm font-medium text-gray-700">
                          Bairro
                        </label>
                        <select
                          id="analytics-neighborhood"
                          value={analyticsNeighborhoodId}
                          onChange={handleAnalyticsNeighborhoodChange}
                          className="block min-h-[42px] w-full rounded-md border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:ring-blue-500"
                        >
                          <option value="">Todos os bairros</option>
                          {[...neighborhoods]
                            .sort((left, right) => left.bairro.localeCompare(right.bairro, 'pt-BR'))
                            .map((neighborhood) => (
                              <option key={neighborhood.id} value={neighborhood.id}>
                                {neighborhood.bairro}
                              </option>
                            ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="analytics-status" className="mb-1 block text-sm font-medium text-gray-700">
                          Status da ocorrência
                        </label>
                        <select
                          id="analytics-status"
                          value={analyticsStatus}
                          onChange={handleAnalyticsStatusChange}
                          className="block min-h-[42px] w-full rounded-md border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:ring-blue-500"
                        >
                          <option value="">Intermitência e falta de água</option>
                          <option value="intermitente">Somente intermitência</option>
                          <option value="falta">Somente falta de água</option>
                        </select>
                      </div>
                    </div>

                    {analyticsPeriod === 'custom' && (
                      <div className="grid grid-cols-1 gap-4 border-t border-gray-200 pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                        <div>
                          <label htmlFor="analytics-from" className="mb-1 block text-sm font-medium text-gray-700">
                            Data inicial
                          </label>
                          <input
                            id="analytics-from"
                            type="date"
                            value={analyticsCustomRange.from}
                            onChange={(event) => setAnalyticsCustomRange((current) => ({
                              ...current,
                              from: event.target.value
                            }))}
                            className="block min-h-[42px] w-full rounded-md border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <label htmlFor="analytics-to" className="mb-1 block text-sm font-medium text-gray-700">
                            Data final
                          </label>
                          <input
                            id="analytics-to"
                            type="date"
                            value={analyticsCustomRange.to}
                            onChange={(event) => setAnalyticsCustomRange((current) => ({
                              ...current,
                              to: event.target.value
                            }))}
                            className="block min-h-[42px] w-full rounded-md border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:ring-blue-500"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleCustomPeriodApply}
                          disabled={analyticsLoading}
                          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <FunnelIcon className="h-4 w-4" />
                          Aplicar
                        </button>
                      </div>
                    )}

                    {(analyticsNeighborhoodId || analyticsStatus || analyticsPeriod === 'custom') && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleClearAnalyticsFilters}
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
                        >
                          <XMarkIcon className="h-4 w-4" />
                          Limpar filtros
                        </button>
                      </div>
                    )}
                  </div>
                </section>

                {analyticsError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {analyticsError}
                  </div>
                )}

                {analyticsLoading ? (
                  <div className="text-center py-12">
                    <div className="text-gray-500">Carregando análises...</div>
                  </div>
                ) : analyticsOverview ? (
                  <>
                    <section className="space-y-3">
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">Situação atual</h3>
                        <p className="text-sm text-gray-500">Status mais recente dos bairros monitorados</p>
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                        <AnalyticsMetricCard
                          icon={HomeIcon}
                          iconClass="text-blue-600"
                          label="Bairros monitorados"
                          value={analyticsOverview.now?.total ?? 0}
                        />
                        <AnalyticsMetricCard
                          icon={CheckCircleIcon}
                          iconClass="text-green-600"
                          label="Normal"
                          value={analyticsOverview.now?.normal ?? 0}
                        />
                        <AnalyticsMetricCard
                          icon={SignalIcon}
                          iconClass="text-orange-600"
                          label="Intermitência"
                          value={analyticsOverview.now?.intermitente ?? 0}
                        />
                        <AnalyticsMetricCard
                          icon={XCircleIcon}
                          iconClass="text-red-600"
                          label="Sem água"
                          value={analyticsOverview.now?.falta ?? 0}
                        />
                        <AnalyticsMetricCard
                          icon={QuestionMarkCircleIcon}
                          iconClass="text-gray-500"
                          label="Sem informação"
                          value={analyticsOverview.now?.sem_informacao ?? 0}
                        />
                      </div>
                    </section>

                    <section className="space-y-3">
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">Indicadores do período</h3>
                        <p className="text-sm text-gray-500">Ocorrências e recuperação no intervalo selecionado</p>
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                        <AnalyticsMetricCard
                          icon={ExclamationTriangleIcon}
                          iconClass="text-red-600"
                          label="Incidentes"
                          value={analyticsOverview.incidents?.total ?? 0}
                          description={analyticsStatus
                            ? analyticsStatus === 'falta' ? 'Faltas de água registradas' : 'Intermitências registradas'
                            : `${analyticsOverview.incidents?.intermitente ?? 0} intermitências | ${analyticsOverview.incidents?.falta ?? 0} faltas`}
                        />
                        <AnalyticsMetricCard
                          icon={MapPinIcon}
                          iconClass="text-violet-600"
                          label="Bairros afetados"
                          value={analyticsOverview.incidents?.affected_neighborhoods ?? 0}
                          description={`de ${analyticsOverview.now?.total ?? 0} monitorados`}
                        />
                        <AnalyticsMetricCard
                          icon={ClockIcon}
                          iconClass="text-orange-600"
                          label="Downtime total"
                          value={formatDuration(analyticsOverview.downtime?.total_min)}
                          description={analyticsStatus
                            ? analyticsStatus === 'falta'
                              ? `${formatDuration(analyticsOverview.downtime?.falta_min)} sem água`
                              : `${formatDuration(analyticsOverview.downtime?.intermitente_min)} em intermitência`
                            : `${formatDuration(analyticsOverview.downtime?.intermitente_min)} intermitente | ${formatDuration(analyticsOverview.downtime?.falta_min)} sem água`}
                        />
                        <AnalyticsMetricCard
                          icon={ArrowPathIcon}
                          iconClass="text-teal-600"
                          label="MTTR"
                          value={formatDuration(analyticsOverview.mttr_min)}
                          description={`${analyticsOverview.resolved_incidents ?? 0} recuperações concluídas`}
                        />
                        <AnalyticsMetricCard
                          icon={CheckCircleIcon}
                          iconClass="text-green-600"
                          label="Disponibilidade"
                          value={`${Number(analyticsOverview.availability_pct || 0).toFixed(1)}%`}
                          description="No período e escopo selecionados"
                        />
                      </div>
                    </section>

                    <section className="space-y-3">
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">Bairros mais afetados</h3>
                        <p className="text-sm text-gray-500">Ranking consolidado no período selecionado</p>
                      </div>
                      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
                          <div className="border-b border-gray-200 px-4 py-4 sm:px-6">
                            <h4 className="font-semibold text-gray-900">Mais incidentes</h4>
                            <p className="mt-1 text-sm text-gray-500">Quantidade de ocorrências registradas</p>
                          </div>
                          <ul className="divide-y divide-gray-200">
                            {(analyticsData.ranking?.by_incidents?.length ?? 0) > 0 ? (
                              analyticsData.ranking.by_incidents.slice(0, 5).map((item, index) => (
                                <li key={item.neighborhood_id} className="px-4 py-3 sm:px-6">
                                  <div className="flex min-w-0 items-center justify-between gap-4">
                                    <div className="flex min-w-0 items-center gap-3">
                                      <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 text-sm font-semibold text-gray-700">
                                        {index + 1}
                                      </span>
                                      <div className="min-w-0">
                                        <p className="truncate text-sm font-medium text-gray-900">{item.name}</p>
                                        {!analyticsStatus && (
                                          <p className="text-xs text-gray-500">
                                            {item.intermitente} intermitências | {item.falta} faltas
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                    <span className="flex-shrink-0 text-sm font-semibold text-gray-900">
                                      {item.count}
                                    </span>
                                  </div>
                                </li>
                              ))
                            ) : (
                              <li className="px-4 py-8 text-center text-sm text-gray-500">
                                Nenhum incidente registrado
                              </li>
                            )}
                          </ul>
                        </div>

                        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
                          <div className="border-b border-gray-200 px-4 py-4 sm:px-6">
                            <h4 className="font-semibold text-gray-900">Maior downtime</h4>
                            <p className="mt-1 text-sm text-gray-500">Tempo acumulado de indisponibilidade</p>
                          </div>
                          <ul className="divide-y divide-gray-200">
                            {(analyticsData.ranking?.by_downtime_min?.length ?? 0) > 0 ? (
                              analyticsData.ranking.by_downtime_min.slice(0, 5).map((item, index) => (
                                <li key={item.neighborhood_id} className="px-4 py-3 sm:px-6">
                                  <div className="flex min-w-0 items-center justify-between gap-4">
                                    <div className="flex min-w-0 items-center gap-3">
                                      <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 text-sm font-semibold text-gray-700">
                                        {index + 1}
                                      </span>
                                      <div className="min-w-0">
                                        <p className="truncate text-sm font-medium text-gray-900">{item.name}</p>
                                        {!analyticsStatus && (
                                          <p className="text-xs text-gray-500">
                                            {formatDuration(item.intermitente_min)} intermitente | {formatDuration(item.falta_min)} sem água
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                    <span className="flex-shrink-0 text-sm font-semibold text-gray-900">
                                      {formatDuration(item.minutes)}
                                    </span>
                                  </div>
                                </li>
                              ))
                            ) : (
                              <li className="px-4 py-8 text-center text-sm text-gray-500">
                                Nenhum downtime registrado
                              </li>
                            )}
                          </ul>
                        </div>
                      </div>
                    </section>

                    <section className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
                      <div className="flex flex-col gap-3 border-b border-gray-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                        <div>
                          <h3 className="font-semibold text-gray-900">
                            Incidentes por {{ hour: 'hora', day: 'dia', week: 'semana', month: 'mês' }[analyticsData.timeseries?.granularity] || 'dia'}
                          </h3>
                          <p className="mt-1 text-sm text-gray-500">Distribuição das ocorrências no período</p>
                        </div>
                        <div className="flex items-center gap-4 text-xs text-gray-600">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-sm bg-orange-500"></span>
                            Intermitência
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-sm bg-red-500"></span>
                            Falta de água
                          </span>
                        </div>
                      </div>

                      {hasTimeseriesIncidents ? (
                        <div className="overflow-x-auto px-4 py-5 sm:px-6">
                          <div
                            className="flex h-52 items-end gap-2"
                            style={{ minWidth: `${Math.max(640, timeseriesPoints.length * 42)}px` }}
                          >
                            {timeseriesPoints.map((point, index) => {
                              const barHeight = (point.count / maxTimeseriesCount) * 100;
                              const intermitenteHeight = point.count > 0
                                ? (point.intermitente / point.count) * 100
                                : 0;
                              const faltaHeight = point.count > 0
                                ? (point.falta / point.count) * 100
                                : 0;

                              return (
                                <div key={point.date} className="flex h-full min-w-[28px] flex-1 flex-col items-center justify-end">
                                  <span className="mb-1 h-5 text-xs font-medium text-gray-600">
                                    {point.count || ''}
                                  </span>
                                  <div className="flex h-36 w-full max-w-[28px] items-end border-b border-gray-300">
                                    <div
                                      className="flex w-full flex-col justify-end overflow-hidden rounded-t-sm"
                                      style={{ height: `${barHeight}%` }}
                                      title={`${formatTimeseriesLabel(point.date, analyticsData.timeseries.granularity)}: ${point.count} incidentes`}
                                    >
                                      {point.intermitente > 0 && (
                                        <div className="w-full bg-orange-500" style={{ height: `${intermitenteHeight}%` }}></div>
                                      )}
                                      {point.falta > 0 && (
                                        <div className="w-full bg-red-500" style={{ height: `${faltaHeight}%` }}></div>
                                      )}
                                    </div>
                                  </div>
                                  <span className="mt-2 h-5 whitespace-nowrap text-[11px] text-gray-500">
                                    {index % timeseriesLabelStep === 0
                                      ? formatTimeseriesLabel(point.date, analyticsData.timeseries.granularity)
                                      : ''}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="px-4 py-10 text-center text-sm text-gray-500">
                          Nenhum incidente registrado neste período
                        </div>
                      )}
                    </section>
                  </>
                ) : (
                  <div className="text-center py-12">
                    <div className="text-gray-500">Nenhum dado disponível para o período selecionado</div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {showModal && (
          <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
            <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
              <div className="mt-3">
                <h3 className="text-lg font-medium text-gray-900 mb-4">
                  {editingNeighborhood ? 'Editar Bairro' : 'Adicionar Bairro'}
                </h3>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Nome do Bairro
                    </label>
                    <input
                      type="text"
                      value={formData.bairro}
                      onChange={(e) => setFormData({ ...formData, bairro: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Status
                    </label>
                    <select
                        value={formData.status}
                        onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                        required
                      >
                        <option value="normal">Normal</option>
                        <option value="intermitente">Intermitente</option>
                        <option value="falta">Sem Água</option>
                        <option value="sem_informacao">Sem Informação</option>
                      </select>
                  </div>
                  <div className="flex justify-end space-x-3 pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        setShowModal(false);
                        setEditingNeighborhood(null);
                        setFormData({ bairro: '', status: 'sem_informacao' });
                      }}
                      className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-200 rounded-md hover:bg-gray-300"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
                    >
                      {editingNeighborhood ? 'Atualizar' : 'Criar'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {showUserModal && canManageUsers && (
          <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
            <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
              <div className="mt-3">
                <h3 className="text-lg font-medium text-gray-900 mb-4">
                  {editingUser ? 'Editar Usuário' : 'Adicionar Usuário'}
                </h3>
                <form onSubmit={handleUserSubmit} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Nome
                    </label>
                    <input
                      type="text"
                      value={userFormData.name}
                      onChange={(e) => setUserFormData({ ...userFormData, name: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Email
                    </label>
                    <input
                      type="email"
                      value={userFormData.email}
                      onChange={(e) => setUserFormData({ ...userFormData, email: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Senha {editingUser && '(deixe em branco para manter a atual)'}
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={userFormData.password}
                        onChange={(e) => setUserFormData({ ...userFormData, password: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 pr-10"
                        required={!editingUser}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center"
                      >
                        {showPassword ? (
                          <EyeSlashIcon className="h-4 w-4 text-gray-400" />
                        ) : (
                          <EyeIcon className="h-4 w-4 text-gray-400" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Função
                    </label>
                    <select
                      value={userFormData.role}
                      onChange={(e) => setUserFormData({ ...userFormData, role: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="user">Usuário</option>
                      <option value="operator">Operador</option>
                      <option value="admin">Administrador</option>
                    </select>
                  </div>
                  <div className="flex justify-end space-x-3 pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserModal(false);
                        setEditingUser(null);
                        setUserFormData({ name: '', email: '', password: '', role: 'user' });
                        setShowPassword(false);
                      }}
                      className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-200 rounded-md hover:bg-gray-300"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
                    >
                      {editingUser ? 'Atualizar' : 'Criar'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Coordenadas */}
        {showCoordsModal && (
          <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
            <div className="relative top-20 mx-auto p-5 border w-11/12 max-w-4xl shadow-lg rounded-md bg-white">
              <div className="mt-3">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-medium text-gray-900">
                    Editar Coordenadas - {editingCoords?.bairro}
                  </h3>
                  <button
                    onClick={() => {
                      setShowCoordsModal(false);
                      setEditingCoords(null);
                    }}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    <span className="sr-only">Fechar</span>
                    ✕
                  </button>
                </div>
                
                <div className="mb-4">
                  <p className="text-sm text-gray-600">
                    Selecione a localização do bairro <strong>{editingCoords?.bairro}</strong> no mapa abaixo.
                  </p>
                  {editingCoords?.latitude && editingCoords?.longitude && (
                    <p className="text-sm text-blue-600 mt-1">
                      Coordenadas atuais: {parseFloat(editingCoords.latitude).toFixed(6)}, {parseFloat(editingCoords.longitude).toFixed(6)}
                    </p>
                  )}
                </div>

                <MapPicker
                  initialLatLng={
                    editingCoords?.latitude && editingCoords?.longitude
                      ? [parseFloat(editingCoords.latitude), parseFloat(editingCoords.longitude)]
                      : null
                  }
                  onPick={handleUpdateCoords}
                  disabled={savingCoords}
                />

                <div className="mt-6 flex justify-end space-x-3">
                  <button
                    onClick={() => {
                      setShowCoordsModal(false);
                      setEditingCoords(null);
                    }}
                    className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
