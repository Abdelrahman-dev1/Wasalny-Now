export interface EmergencyContact {
  id: string;
  label: string;
  phone: string;
  villageName: string;
}

export const SITE_CONFIG = {
  name: process.env.NEXT_PUBLIC_APP_NAME || "Wasalny-Now",
  adminEmail: "abdo.ashraf.work1@gmail.com",
  adminPhone: "01016605189",
  whatsappTestGroup: "https://chat.whatsapp.com/Ktvu4rgt9QhEWTP6s4fX7y?s=cl&p=a&iam=2",
  defaultEmergencyContacts: [
    {
      id: "admin-dispatch",
      label: "إدارة التشغيل والطوارئ",
      phone: "01016605189",
      villageName: "جميع القرى",
    },
  ] as EmergencyContact[],
};
