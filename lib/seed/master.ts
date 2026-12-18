// Vendor master and owners directory. All names and companies are fictional.
import { makeGstin } from "@/lib/core/gstin";
import type { Person, Vendor } from "@/lib/types";

export const COMPANY = {
  name: "Aranya Home Products Ltd (fictional)",
  city: "Gurugram",
  state: "Haryana",
  gstin: makeGstin("06", "AAHCA5127K"),
};

function vendor(id: string, name: string, state: string, stateCode: string, pan: string, contact: string): Vendor {
  return {
    record_type: "vendor",
    record_id: id,
    name,
    gstin: makeGstin(stateCode, pan),
    pan,
    state,
    contact_name: contact,
    contact_email: `${contact.toLowerCase().replace(/ /g, ".")}@example.com`,
  };
}

export const V = {
  saffron: vendor("VM-101", "Saffron Flexi Packaging Pvt Ltd", "Maharashtra", "27", "AAOCS4410F", "Meera Kulkarni"),
  neelgiri: vendor("VM-102", "Neelgiri Corrugators Pvt Ltd", "Haryana", "06", "AAKCN2286P", "Harpreet Sandhu"),
  tarang: vendor("VM-103", "Tarang Polymers Pvt Ltd", "Gujarat", "24", "AAFCT6620Q", "Kunal Desai"),
  kaveri: vendor("VM-104", "Kaveri Fasteners LLP", "Karnataka", "29", "AAKFK3381H", "Deepa Hegde"),
  indus: vendor("VM-105", "Indus Brightware Pvt Ltd", "Uttar Pradesh", "09", "AACCI7754B", "Arvind Tiwari"),
  malabar: vendor("VM-106", "Malabar Coir Works Pvt Ltd", "Kerala", "32", "AAGCM1189D", "Joseph Varghese"),
  ostwal: vendor("VM-107", "Ostwal Textiles Pvt Ltd", "Rajasthan", "08", "AAJCO4471R", "Manish Jain"),
  dhauladhar: vendor("VM-108", "Dhauladhar Wood Crafts Pvt Ltd", "Himachal Pradesh", "02", "AAECD5532L", "Ankit Thakur"),
  sundarban: vendor("VM-109", "Sundarban Jute Mills Pvt Ltd", "West Bengal", "19", "AADCS8817M", "Soumya Ghosh"),
  vindhya: vendor("VM-110", "Vindhya Ceramics Pvt Ltd", "Madhya Pradesh", "23", "AABCV3390E", "Rahul Choudhary"),
  chinar: vendor("VM-111", "Chinar Glassworks Pvt Ltd", "Delhi", "07", "AAHCC6043J", "Farah Qureshi"),
  mahanadi: vendor("VM-112", "Mahanadi Metal Pressings Pvt Ltd", "Odisha", "21", "AAMCM2675K", "Subhashree Pattnaik"),
  godavari: vendor("VM-113", "Godavari Home Textiles Pvt Ltd", "Telangana", "36", "AALCG9120N", "Lakshmi Reddy"),
  satluj: vendor("VM-114", "Satluj Office Solutions Pvt Ltd", "Punjab", "03", "AANCS4308G", "Gurmeet Bains"),
  narmada: vendor("VM-115", "Narmada Plastoware Pvt Ltd", "Gujarat", "24", "AAPCN7712C", "Hetal Shah"),
  aravali: vendor("VM-116", "Aravali Labels Pvt Ltd", "Haryana", "06", "AAQCA1956F", "Pooja Yadav"),
};

export const VENDORS: Vendor[] = Object.values(V);

// Other registrations of master vendors (same PAN, different state). Not in the vendor master.
export const OTHER_GSTINS = {
  tarangMaharashtra: makeGstin("27", V.tarang.pan),
  kaveriTamilNadu: makeGstin("33", V.kaveri.pan),
};

function person(id: string, name: string, team: Person["team"], role: string, location: string): Person {
  return {
    record_type: "person",
    record_id: id,
    name,
    team,
    role,
    email: `${name.toLowerCase().replace(/ /g, ".")}@example.com`,
    location,
  };
}

export const P = {
  aditya: person("OD-01", "Aditya Bansal", "tax", "GST Executive", "Gurugram head office"),
  rohan: person("OD-02", "Rohan Mehta", "procurement", "Procurement Buyer", "Gurugram head office"),
  shalini: person("OD-03", "Shalini Iyer", "procurement", "Procurement Buyer", "Gurugram head office"),
  neha: person("OD-04", "Neha Kapoor", "accounts_payable", "Accounts Payable Executive", "Gurugram head office"),
  vikram: person("OD-05", "Vikram Saini", "warehouse", "Warehouse Lead", "Manesar plant"),
  priya: person("OD-06", "Priya Raghavan", "tax", "Indirect Tax Manager", "Gurugram head office"),
};

export const PEOPLE: Person[] = Object.values(P);
