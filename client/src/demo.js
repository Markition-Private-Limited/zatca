// Demo mode: the site runs without the backend, signed in as a sample owner, on sample data.
// Set this to false once the server is deployed, to require sign-in and use real data.
export const DEMO = true;

let company = {
  legalNameEn: 'Al Manar Demo Trading',
  legalNameAr: 'المنار التجريبية للتجارة',
  vatNumber: '300000000000003',
  crNumber: '1010000000',
  address: {
    buildingNumber: '1234',
    streetName: 'King Fahd Road',
    district: 'Al Olaya',
    city: 'Riyadh',
    postalCode: '12211',
    additionalNumber: '5678',
    country: 'SA',
  },
  isProfileComplete: true,
  isTrialActive: true,
};

export const DEMO_USER = { email: 'admin@zatca-demo.local', role: 'owner', company };

const users = [{ _id: 'demo-owner', email: DEMO_USER.email, role: 'owner' }];
let pendingInvites = [];

// Stand-ins for the server calls the signed-in pages make. Kept in memory until reload.
export const demoApi = {
  getCompany: async () => ({ company }),
  updateCompany: async (body) => {
    company = { ...company, ...body };
    return { company };
  },
  listTeam: async () => ({ users, pendingInvites }),
  inviteTeammate: async ({ email, role }) => {
    pendingInvites = [...pendingInvites, { _id: `demo-${Date.now()}`, email, role }];
    return {};
  },
};
