export interface BdDistrict {
  name: string;
  upazilas: string[];
}

export interface BdDivision {
  name: string;
  districts: BdDistrict[];
}

export const BD_LOCATIONS: BdDivision[] = [
  {
    name: 'Dhaka',
    districts: [
      {
        name: 'Dhaka',
        upazilas: [
          'Dhanmondi',
          'Gulshan',
          'Banani',
          'Uttara',
          'Mirpur',
          'Mohammadpur',
          'Badda',
          'Motijheel',
          'Tejgaon',
          'Rampura',
          'Khilgaon',
          'Jatrabari',
          'Wari',
          'Lalbagh',
          'Pallabi',
          'Savar',
          'Keraniganj',
          'Dhamrai',
          'Dohar',
          'Nawabganj',
        ],
      },
      {
        name: 'Gazipur',
        upazilas: ['Gazipur Sadar', 'Tongi', 'Kaliakair', 'Kaliganj', 'Kapasia', 'Sreepur'],
      },
      {
        name: 'Narayanganj',
        upazilas: ['Narayanganj Sadar', 'Siddhirganj', 'Fatullah', 'Bandar', 'Rupganj', 'Sonargaon', 'Araihazar'],
      },
      {
        name: 'Tangail',
        upazilas: ['Tangail Sadar', 'Mirzapur', 'Kalihati', 'Madhupur', 'Sakhipur', 'Ghatail', 'Nagarpur', 'Basail'],
      },
      {
        name: 'Narsingdi',
        upazilas: ['Narsingdi Sadar', 'Palash', 'Shibpur', 'Raipura', 'Monohardi', 'Belabo'],
      },
      {
        name: 'Manikganj',
        upazilas: ['Manikganj Sadar', 'Singair', 'Saturia', 'Shivalaya', 'Ghior', 'Harirampur', 'Daulatpur'],
      },
      {
        name: 'Munshiganj',
        upazilas: ['Munshiganj Sadar', 'Sreenagar', 'Sirajdikhan', 'Lohajang', 'Gazaria', 'Tongibari'],
      },
      {
        name: 'Faridpur',
        upazilas: ['Faridpur Sadar', 'Bhanga', 'Boalmari', 'Alfadanga', 'Madhukhali', 'Nagarkanda', 'Sadarpur'],
      },
      {
        name: 'Gopalganj',
        upazilas: ['Gopalganj Sadar', 'Kashiani', 'Kotalipara', 'Muksudpur', 'Tungipara'],
      },
      {
        name: 'Kishoreganj',
        upazilas: ['Kishoreganj Sadar', 'Bhairab', 'Bajitpur', 'Katiadi', 'Karimganj', 'Pakundia', 'Hossainpur'],
      },
      {
        name: 'Madaripur',
        upazilas: ['Madaripur Sadar', 'Shibchar', 'Kalkini', 'Rajoir'],
      },
      {
        name: 'Rajbari',
        upazilas: ['Rajbari Sadar', 'Pangsha', 'Goalanda', 'Baliakandi', 'Kalukhali'],
      },
      {
        name: 'Shariatpur',
        upazilas: ['Shariatpur Sadar', 'Naria', 'Zanjira', 'Damudya', 'Bhedarganj', 'Gosairhat'],
      },
    ],
  },
  {
    name: 'Chattogram',
    districts: [
      {
        name: 'Chattogram',
        upazilas: [
          'Kotwali',
          'Panchlaish',
          'Agrabad / Double Mooring',
          'Khulshi',
          'Halishahar',
          'Patenga',
          'Pahartali',
          'Hathazari',
          'Sitakunda',
          'Mirsharai',
          'Patiya',
          'Raozan',
          'Boalkhali',
          'Anwara',
          'Lohagara',
          'Satkania',
        ],
      },
      {
        name: "Cox's Bazar",
        upazilas: ["Cox's Bazar Sadar", 'Chakaria', 'Teknaf', 'Ukhia', 'Ramu', 'Maheshkhali', 'Pekua', 'Kutubdia'],
      },
      {
        name: 'Cumilla',
        upazilas: ['Cumilla Sadar', 'Daudkandi', 'Chandina', 'Laksam', 'Debidwar', 'Muradnagar', 'Burichang', 'Chauddagram'],
      },
      {
        name: 'Brahmanbaria',
        upazilas: ['Brahmanbaria Sadar', 'Ashuganj', 'Kasba', 'Nabinagar', 'Sarail', 'Akhaura', 'Bancharampur'],
      },
      {
        name: 'Noakhali',
        upazilas: ['Noakhali Sadar', 'Begumganj', 'Chatkhil', 'Companiganj', 'Senbagh', 'Hatiya', 'Subarnachar'],
      },
      {
        name: 'Feni',
        upazilas: ['Feni Sadar', 'Chhagalnaiya', 'Daganbhuiyan', 'Parshuram', 'Sonagazi', 'Fulgazi'],
      },
      {
        name: 'Chandpur',
        upazilas: ['Chandpur Sadar', 'Hajiganj', 'Matlab North', 'Matlab South', 'Shahrasti', 'Faridganj', 'Kachua'],
      },
      {
        name: 'Lakshmipur',
        upazilas: ['Lakshmipur Sadar', 'Raipur', 'Ramganj', 'Ramgati', 'Kamalnagar'],
      },
      {
        name: 'Rangamati',
        upazilas: ['Rangamati Sadar', 'Kaptai', 'Baghaichhari', 'Barkal', 'Langadu', 'Rajasthali'],
      },
      {
        name: 'Khagrachhari',
        upazilas: ['Khagrachhari Sadar', 'Dighinala', 'Panchhari', 'Matiranga', 'Ramgarh', 'Manikchhari'],
      },
      {
        name: 'Bandarban',
        upazilas: ['Bandarban Sadar', 'Lama', 'Thanchi', 'Ruma', 'Rowangchhari', 'Naikhongchhari', 'Alikadam'],
      },
    ],
  },
  {
    name: 'Sylhet',
    districts: [
      {
        name: 'Sylhet',
        upazilas: ['Sylhet Sadar', 'Zindabazar', 'Beanibazar', 'Golapganj', 'Bishwanath', 'Fenchuganj', 'Companiganj', 'Jaintiapur', 'Kanaighat', 'Zakiganj'],
      },
      {
        name: 'Moulvibazar',
        upazilas: ['Moulvibazar Sadar', 'Sreemangal', 'Kulaura', 'Kamalganj', 'Barlekha', 'Rajnagar', 'Juri'],
      },
      {
        name: 'Habiganj',
        upazilas: ['Habiganj Sadar', 'Madhabpur', 'Chunarughat', 'Bahubal', 'Nabiganj', 'Shaistaganj', 'Lakhai'],
      },
      {
        name: 'Sunamganj',
        upazilas: ['Sunamganj Sadar', 'Chhatak', 'Jagannathpur', 'Derai', 'Tahirpur', 'Bishwamvarpur', 'Dharampasha'],
      },
    ],
  },
  {
    name: 'Rajshahi',
    districts: [
      {
        name: 'Rajshahi',
        upazilas: ['Boalia', 'Motihar', 'Rajpara', 'Shah Makhdum', 'Paba', 'Godagari', 'Bagha', 'Charghat', 'Puthia', 'Tanore'],
      },
      {
        name: 'Bogura',
        upazilas: ['Bogura Sadar', 'Sherpur', 'Shajahanpur', 'Shibganj', 'Gabtali', 'Adamdighi', 'Dupchanchia', 'Sariakandi'],
      },
      {
        name: 'Pabna',
        upazilas: ['Pabna Sadar', 'Ishwardi', 'Bera', 'Santhia', 'Sujanagar', 'Chatmohar', 'Atgharia', 'Faridpur'],
      },
      {
        name: 'Sirajganj',
        upazilas: ['Sirajganj Sadar', 'Shahjadpur', 'Ullahpara', 'Belkuchi', 'Kazipur', 'Raiganj', 'Kamarkhanda'],
      },
      {
        name: 'Naogaon',
        upazilas: ['Naogaon Sadar', 'Mohadevpur', 'Patnitala', 'Manda', 'Raninagar', 'Atrai', 'Sapahar'],
      },
      {
        name: 'Natore',
        upazilas: ['Natore Sadar', 'Singra', 'Baraigram', 'Gurudaspur', 'Lalpur', 'Bagatipara'],
      },
      {
        name: 'Chapainawabganj',
        upazilas: ['Chapainawabganj Sadar', 'Shibganj', 'Gomastapur', 'Nachole', 'Bholahat'],
      },
      {
        name: 'Joypurhat',
        upazilas: ['Joypurhat Sadar', 'Panchbibi', 'Kalai', 'Khetlal', 'Akkelpur'],
      },
    ],
  },
  {
    name: 'Khulna',
    districts: [
      {
        name: 'Khulna',
        upazilas: ['Khulna Sadar', 'Sonadanga', 'Khalishpur', 'Daulatpur', 'Dumuria', 'Batiaghata', 'Phultala', 'Rupsha', 'Paikgachha'],
      },
      {
        name: 'Jashore',
        upazilas: ['Jashore Sadar', 'Benapole / Sharsha', 'Jhikargachha', 'Abhaynagar', 'Manirampur', 'Keshabpur', 'Chaugachha'],
      },
      {
        name: 'Kushtia',
        upazilas: ['Kushtia Sadar', 'Kumarkhali', 'Bheramara', 'Daulatpur', 'Mirpur', 'Khoksa'],
      },
      {
        name: 'Satkhira',
        upazilas: ['Satkhira Sadar', 'Kalaroa', 'Tala', 'Kaliganj', 'Shyamnagar', 'Assasuni', 'Debhata'],
      },
      {
        name: 'Bagerhat',
        upazilas: ['Bagerhat Sadar', 'Mongla', 'Fakirhat', 'Morrelganj', 'Rampal', 'Chitalmari', 'Kachua'],
      },
      {
        name: 'Jhenaidah',
        upazilas: ['Jhenaidah Sadar', 'Kaliganj', 'Kotchandpur', 'Maheshpur', 'Shailkupa', 'Harinakunda'],
      },
      {
        name: 'Chuadanga',
        upazilas: ['Chuadanga Sadar', 'Alamdanga', 'Damurhuda', 'Jibannagar'],
      },
      {
        name: 'Magura',
        upazilas: ['Magura Sadar', 'Sreepur', 'Mohammadpur', 'Shalikha'],
      },
      {
        name: 'Meherpur',
        upazilas: ['Meherpur Sadar', 'Gangni', 'Mujibnagar'],
      },
      {
        name: 'Narail',
        upazilas: ['Narail Sadar', 'Lohagara', 'Kalia'],
      },
    ],
  },
  {
    name: 'Barishal',
    districts: [
      {
        name: 'Barishal',
        upazilas: ['Barishal Sadar', 'Bakerganj', 'Babuganj', 'Gournadi', 'Wazirpur', 'Banaripara', 'Mehendiganj', 'Muladi'],
      },
      {
        name: 'Patuakhali',
        upazilas: ['Patuakhali Sadar', 'Kalapara', 'Galachipa', 'Bauphal', 'Dashmina', 'Mirzaganj', 'Dumki'],
      },
      {
        name: 'Bhola',
        upazilas: ['Bhola Sadar', 'Char Fasson', 'Lalmohan', 'Borhanuddin', 'Daulatkhan', 'Tazumuddin', 'Manpura'],
      },
      {
        name: 'Pirojpur',
        upazilas: ['Pirojpur Sadar', 'Mathbaria', 'Bhandaria', 'Nesarabad', 'Nazirpur', 'Kawkhali'],
      },
      {
        name: 'Barguna',
        upazilas: ['Barguna Sadar', 'Amtali', 'Patharghata', 'Betagi', 'Bamna', 'Taltali'],
      },
      {
        name: 'Jhalokati',
        upazilas: ['Jhalokati Sadar', 'Nalchity', 'Rajapur', 'Kathalia'],
      },
    ],
  },
  {
    name: 'Rangpur',
    districts: [
      {
        name: 'Rangpur',
        upazilas: ['Rangpur Sadar', 'Badarganj', 'Gangachhara', 'Kaunia', 'Mithapukur', 'Pirgachha', 'Pirganj', 'Taraganj'],
      },
      {
        name: 'Dinajpur',
        upazilas: ['Dinajpur Sadar', 'Birganj', 'Parbatipur', 'Phulbari', 'Birampur', 'Chirirbandar', 'Setabganj / Bochaganj'],
      },
      {
        name: 'Gaibandha',
        upazilas: ['Gaibandha Sadar', 'Gobindaganj', 'Palashbari', 'Sadullapur', 'Sundarganj', 'Saghata'],
      },
      {
        name: 'Kurigram',
        upazilas: ['Kurigram Sadar', 'Ulipur', 'Nageshwari', 'Bhurungamari', 'Rajarhat', 'Chilmari', 'Phulbari'],
      },
      {
        name: 'Nilphamari',
        upazilas: ['Nilphamari Sadar', 'Saidpur', 'Jaldhaka', 'Domar', 'Dimla', 'Kishoreganj'],
      },
      {
        name: 'Lalmonirhat',
        upazilas: ['Lalmonirhat Sadar', 'Hatibandha', 'Kaliganj', 'Aditmari', 'Patgram'],
      },
      {
        name: 'Thakurgaon',
        upazilas: ['Thakurgaon Sadar', 'Pirganj', 'Ranisankail', 'Baliadangi', 'Haripur'],
      },
      {
        name: 'Panchagarh',
        upazilas: ['Panchagarh Sadar', 'Boda', 'Debiganj', 'Tetulia', 'Atwari'],
      },
    ],
  },
  {
    name: 'Mymensingh',
    districts: [
      {
        name: 'Mymensingh',
        upazilas: ['Mymensingh Sadar', 'Bhaluka', 'Trishal', 'Muktagachha', 'Gaffargaon', 'Fulbaria', 'Phulpur', 'Gauripur', 'Ishwarganj'],
      },
      {
        name: 'Jamalpur',
        upazilas: ['Jamalpur Sadar', 'Sarishabari', 'Melandaha', 'Islampur', 'Dewanganj', 'Madarganj', 'Bakshiganj'],
      },
      {
        name: 'Netrokona',
        upazilas: ['Netrokona Sadar', 'Kendua', 'Durgapur', 'Mohanganj', 'Kalmakanda', 'Purbadhala', 'Atpara'],
      },
      {
        name: 'Sherpur',
        upazilas: ['Sherpur Sadar', 'Nakla', 'Nalitabari', 'Sreebardi', 'Jhenaigati'],
      },
    ],
  },
];

export function isInsideDhaka(division: string, district: string): boolean {
  return (
    division.trim().toLowerCase() === 'dhaka' &&
    district.trim().toLowerCase() === 'dhaka'
  );
}
